// Live-mode browser run: the real frontend (VITE_NEXUS_API=live) against the real
// backend over HTTP + SSE, driven from Start Project to Delivered.
//
// Started by verify/run-live.sh, which brings both servers up first.
// Needs puppeteer-core and a local Chrome:
//   npm i puppeteer-core && node verify/live-browser.mjs
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'

const APP = 'http://127.0.0.1:5173'
const API = 'http://localhost:4000'
const OUT = '/downloads/build/verify/shots'
const IDEA =
  'A university library system where students search the catalogue, reserve a book, borrow it with a due date and pay overdue fines, and librarians manage stock, members and circulation reports.'

fs.mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// The app uses a hash router, so every route is #/name.
const route = (name) => `${APP}/#/${name}`
const log = (...args) => console.log(...args)

const consoleErrors = []
const pageErrors = []
const failures = []
const note = (label, ok, detail = '') => {
  log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`)
  if (!ok) failures.push(`${label}${detail ? ` - ${detail}` : ''}`)
}

// Hard stop so a stuck step can never eat the whole turn.
const watchdog = setTimeout(() => {
  log('FAIL  watchdog: the run took longer than 100s, stopping')
  process.exit(2)
}, 100000)
watchdog.unref()

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--window-size=1440,1000'],
})
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 1000 })
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})
page.on('pageerror', (err) => pageErrors.push(err.message))

// Navigate inside the SPA (hash router) so the page is never reloaded mid-run.
const navTo = async (name) => {
  const clicked = await page.evaluate((n) => {
    const link = [...document.querySelectorAll('a')].find((a) => (a.getAttribute('href') || '').endsWith('#/' + n))
    if (!link) return false
    link.click()
    return true
  }, name)
  if (!clicked) await page.goto(route(name), { waitUntil: 'domcontentloaded' })
  await sleep(220)
}

const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false })
  log(`      shot ${name}.png`)
}

// Reads the three places the phase shows up: the header badge, the panel overlay
// and the highlighted card in the phase rail. They must always agree.
const readPhase = () =>
  page.evaluate(() => {
    const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null)
    let badge = null
    for (const el of document.querySelectorAll('span, div')) {
      if (el.children.length) continue // leaf only: the badge sits next to other chips
      const m = text(el)?.match(/^Phase (\d+) of (\d+): (.+)$/)
      if (m) {
        badge = { index: Number(m[1]) - 1, total: Number(m[2]), label: m[3] }
        break
      }
    }
    let overlay = null
    const heads = [...document.querySelectorAll('div')].filter((d) => text(d) === 'Current phase')
    if (heads.length) {
      const kids = [...heads[0].parentElement.children]
      const at = kids.findIndex((k) => text(k) === 'Current phase')
      overlay = kids[at + 1] ? text(kids[at + 1]) : null
    }
    const cards = [...document.querySelectorAll('div')].filter((d) => {
      const t = text(d) || ''
      return /^\d{2}\s*\S/.test(t) && d.style && d.style.borderColor
    })
    let rail = null
    for (const card of cards) {
      const m = text(card).match(/^(\d{2})\s*(.+)$/)
      if (!m) continue
      if (/56,\s*189,\s*248/.test(card.style.borderColor)) {
        rail = { index: Number(m[1]) - 1, label: m[2] }
        break
      }
    }
    return { badge, overlay, rail }
  })

const getRun = async (id) => {
  const res = await fetch(`${API}/api/projects/${id}`)
  if (!res.ok) return null
  return (await res.json()).run
}

const gates = []
const phasesSeen = new Set()
const phaseChecks = []
const answered = new Set()

try {
  // ---------------------------------------------------------------- start
  await page.goto(APP, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#brief', { timeout: 20000 })
  await sleep(700)
  await shot('live-01-command-center')

  const badges = await page.evaluate(() => document.body.innerText)
  note('Command Center shows the live backend badge', badges.includes('Live backend'))
  note('Command Center names the backend content mode (offline planner, no key)', badges.includes('offline planner'))

  await page.type('#brief', IDEA, { delay: 0 })
  const typed = await page.evaluate(() => document.querySelector('#brief').value.length)
  note('the brief was typed into the form', typed > 100, `${typed} chars`)
  await page.click('button[type="submit"]')
  for (let i = 0; i < 40 && !page.url().includes('workflow'); i++) await sleep(250)
  note('the app moved to the workflow view after Start project', page.url().includes('workflow'), page.url())
  await sleep(800)
  await shot('live-02-workflow-start')

  const id = await page.evaluate(() => localStorage.getItem('syntra.ui.projectId'))
  note('the run was created through the backend', Boolean(id) && id.startsWith('proj_'), String(id))

  let lastPhaseIndex = -1

  // Intake, the first phase, checked before the run can move on.
  {
    const before = await getRun(id)
    const seen = await readPhase()
    const now = await getRun(id)
    // The UI can be one snapshot behind a phase change; agreeing with either read is correct.
    const agrees = [before, now].find((r) => seen.badge && seen.badge.index === r.phase.index && seen.badge.label === r.phase.label)
    const internal = seen.badge && seen.overlay === seen.badge.label && seen.rail && seen.rail.index === seen.badge.index && seen.rail.label === seen.badge.label
    const ok = Boolean(agrees && internal)
    phaseChecks.push({ phase: 'intake', ok, seen })
    if (seen.badge) phasesSeen.add(seen.badge.index)
    lastPhaseIndex = seen.badge ? seen.badge.index : 0
    note(
      `phase ${seen.badge ? seen.badge.index + 1 : '?'}/11 ${seen.badge ? seen.badge.label : '?'}: badge, overlay, rail and backend agree`,
      ok,
      ok ? '' : JSON.stringify({ seen, backend: now.phase }),
    )
  }

  // Persistence: reload the tab mid-run and let it re-attach to the live stream.
  await page.reload({ waitUntil: 'domcontentloaded' })
  await sleep(1500)
  const resumed = await readPhase()
  note('after a page reload the UI re-attaches to the live run', Boolean(resumed.badge), JSON.stringify(resumed.badge))
  await shot('live-03-after-reload')
  let boardroomShot = false
  let implementationShot = false
  const started = Date.now()
  let poll = 0

  while (Date.now() - started < 90000) {
    poll += 1
    const run = await getRun(id)
    if (!run) throw new Error('the run disappeared from the backend')

    // --- phase agreement, checked at every phase change
    if (run.phase.index !== lastPhaseIndex) {
      await navTo('workflow')
      await sleep(350)
      const seen = await readPhase()
      const now = await getRun(id)
      const agrees = [run, now].find((r) => seen.badge && seen.badge.index === r.phase.index && seen.badge.label === r.phase.label)
      const internal =
        seen.badge && seen.overlay === seen.badge.label && seen.rail && seen.rail.index === seen.badge.index && seen.rail.label === seen.badge.label
      const ok = Boolean(agrees && internal)
      phaseChecks.push({ phase: run.phase.key, ok, seen, backend: now.phase })
      if (seen.badge) phasesSeen.add(seen.badge.index)
      note(
        `phase ${run.phase.index + 1}/${run.phase.total} ${run.phase.label}: badge, overlay, rail and backend agree`,
        ok,
        ok ? '' : JSON.stringify({ seen, backend: now.phase }),
      )
      await shot(`live-phase-${String(seen.badge ? seen.badge.index + 1 : run.phase.index + 1).padStart(2, '0')}-${run.phase.key}`)
      lastPhaseIndex = run.phase.index
    }

    // --- boardroom, while it is debating
    if (!boardroomShot && run.boardroom.messages.length >= 3) {
      await navTo('boardroom')
      await sleep(500)
      const positions = await page.evaluate(() => document.querySelectorAll('p').length)
      await shot('live-04-boardroom')
      note('boardroom page renders live positions', positions > 3, `${run.boardroom.messages.length} positions in the run, ${positions} paragraphs on screen`)
      boardroomShot = true
      await navTo('workflow')
      await sleep(400)
    }

    // --- mid-implementation, with tasks moving
    if (!implementationShot && run.phase.key === 'implementation' && run.tasks.some((t) => t.status === 'in_progress')) {
      await sleep(900)
      await shot('live-05-implementation')
      implementationShot = true
    }

    // --- a CEO gate is waiting
    const pending = run.approvals.filter((a) => a.status === 'pending' && !answered.has(a.id))
    if (pending.length) {
      await navTo('approvals')
      await sleep(500)
      const shown = await page.evaluate((apId) => {
        const body = document.body.innerText
        return { hasId: body.includes(apId), approveButtons: [...document.querySelectorAll('button')].filter((b) => b.textContent.trim().startsWith('Approve')).length }
      }, pending[0].id)
      await shot(`live-06-gate-${pending[0].id}`)
      note(`gate ${pending[0].id} is shown in the UI with an approve control`, shown.hasId && shown.approveButtons >= 1, JSON.stringify(shown))

      const clicked = await page.evaluate(() => {
        const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('Approve'))
        if (!btn) return false
        btn.click()
        return true
      })
      note(`approving ${pending[0].id} from the UI`, clicked)
      answered.add(pending[0].id)
      gates.push({ id: pending[0].id, phase: run.phase.key })

      await sleep(900)
      const after = await getRun(id)
      const decided = after.approvals.find((a) => a.id === pending[0].id)
      note(`${pending[0].id} is recorded as approved and the run resumed`, decided?.status === 'approved' && after.status !== 'awaiting_approval', `${decided?.status} / ${after.status}`)

    }

    if (run.status === 'delivered') break
    if (run.status === 'failed') {
      note('the run ended delivered', false, `status ${run.status}: ${run.logs.slice(-1)[0]?.message}`)
      break
    }
    if (poll % 20 === 0) log(`      ... ${run.status} / ${run.phase.key} / ${run.progress}%`)
    await sleep(150)
  }

  // ---------------------------------------------------------------- delivery
  const final = await getRun(id)
  note('run reached delivered', final.status === 'delivered', final.status)
  note('all three gates were approved from the UI', gates.map((g) => g.id).join(',') === 'ap_architecture,ap_migration,ap_release', gates.map((g) => g.id).join(','))
  note('the UI was sampled in at least 9 of the 11 phases', phasesSeen.size >= 9, `${phasesSeen.size} of 11: ${[...phasesSeen].sort((a, b) => a - b).join(',')}`)
  note('phase agreement held at every phase change', phaseChecks.length > 0 && phaseChecks.every((c) => c.ok), `${phaseChecks.filter((c) => c.ok).length}/${phaseChecks.length}`)

  await navTo('delivery')
  await sleep(900)
  await shot('live-08-delivery')
  const deliveryText = await page.evaluate(() => document.body.innerText)
  note('delivery page shows the delivered pack', /deliver/i.test(deliveryText) && deliveryText.length > 400)

  await navTo('tasks')
  await sleep(700)
  await shot('live-09-task-board')

  await navTo('agents')
  await sleep(700)
  await shot('live-10-agents')

  await navTo('reports')
  await sleep(700)
  await shot('live-11-reports')

  await navTo('workflow')
  await sleep(700)
  await shot('live-12-workflow-final')

  note('no console errors during the whole live run', consoleErrors.length === 0, consoleErrors.slice(0, 4).join(' | '))
  note('no uncaught page errors', pageErrors.length === 0, pageErrors.slice(0, 4).join(' | '))

  fs.writeFileSync(`${OUT}/live-report.json`, JSON.stringify({ id, gates, phases: [...phasesSeen], phaseChecks, consoleErrors, pageErrors, failures }, null, 2))
} catch (err) {
  failures.push(`threw: ${err.message}`)
  log(`FAIL  ${err.message}`)
  try {
    await shot('live-error-state')
  } catch {
    /* ignore */
  }
} finally {
  await browser.close()
}

log('')
log(failures.length ? `${failures.length} failure(s):\n- ${failures.join('\n- ')}` : 'Live browser run: all checks passed.')
process.exit(failures.length ? 1 : 0)
