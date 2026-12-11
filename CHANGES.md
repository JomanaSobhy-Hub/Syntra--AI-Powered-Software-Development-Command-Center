# What changed in this version

## New: the delivery pack shows the actual files

Every artifact the team produces now carries its real body, not just a filename.
`backend/src/prompts.js` asks the model for the file contents, `normalize.js` and
`orchestrator.js` keep them, and the Delivery page has a viewer: pick a file on the
left, read it on the right, copy it with one click.

## New: profile page

`/#/profile` holds the person in the CEO chair: name, email, role and team, plus the
appearance settings and the session.

## New: five themes

Midnight, Violet, Ember, Forest and Daylight. Colours are CSS variables in
`frontend/src/index.css`, and Tailwind reads them through `tailwind.config.js`, so a
theme change repaints the whole app instantly and survives a reload.

## New: sign in / create account

The first launch shows a sign-in screen with two tabs, "Sign in" and "Create account".
The screen has a drifting aurora background, a split layout with the agent team on the
left, an entrance animation and a sheen on the primary button; the animation is switched
off for anyone who has reduced motion turned on.
The account lives on this machine only: it is stored in the browser, the app remembers
you on the next launch, and nothing is sent anywhere.

## New: sign out

There is no account server in this build, so signing out ends the local session and
shows the signed-out screen with a one-click "Sign back in"; the run, the theme and the
profile stay on disk.

## Fixed: the last run reopens after a refresh

`GET /api/projects` lists recent runs, and the UI reopens the newest one on boot, so
refreshing the page no longer leaves every tab empty.

## Fixed: `npm run dev` on Windows

`scripts/dev.mjs` now passes `shell: true` only to the npm child process. Node itself
is spawned without a shell, because its path contains a space on Windows.
