import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { publicDemo } from '../services/nexusApi.js'

/**
 * Local profile and theme. There is no auth in this build, so "signing out"
 * simply ends the local session: the app returns to the signed-out screen and
 * the run stays on disk until someone signs back in.
 */
const PROFILE_KEY = 'syntra.ui.profile'
const THEME_KEY = 'syntra.ui.theme'
const SESSION_KEY = 'syntra.ui.session'

export const THEMES = [
  { id: 'midnight', label: 'Midnight', hint: 'The original dark surface', accent: '#38bdf8', bg: '#05070c', fg: '#e2e8f0' },
  { id: 'violet', label: 'Violet', hint: 'Cool purple, late boardroom', accent: '#a78bfa', bg: '#05070c', fg: '#e2e8f0' },
  { id: 'ember', label: 'Ember', hint: 'Warm orange, high contrast', accent: '#fb923c', bg: '#05070c', fg: '#e2e8f0' },
  { id: 'forest', label: 'Forest', hint: 'Green, calm and low glare', accent: '#34d399', bg: '#05070c', fg: '#e2e8f0' },
  { id: 'daylight', label: 'Daylight', hint: 'Light surface for a projector', accent: '#0284c7', bg: '#f6f8fc', fg: '#0f172a' },
]

export const DEFAULT_PROFILE = { name: 'Jomana', role: 'CEO', team: 'Product', email: '' }

const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : JSON.parse(raw)
  } catch (err) {
    return fallback
  }
}

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (err) {
    /* ignore */
  }
}

const ProfileContext = createContext(null)

export function ProfileProvider({ children }) {
  const [profile, setProfileState] = useState(() => publicDemo ? { ...DEFAULT_PROFILE, name: 'Guest' } : ({ ...DEFAULT_PROFILE, ...read(PROFILE_KEY, {}) }))
  // No profile on disk yet means this is the very first launch, which is when the
  // sign-in screen appears. After one sign-in it never asks again.
  const [hasProfile, setHasProfile] = useState(() => {
    if (publicDemo) return true
    try {
      return localStorage.getItem(PROFILE_KEY) !== null
    } catch (err) {
      return false
    }
  })
  const [theme, setThemeState] = useState(() => read(THEME_KEY, 'midnight'))
  const [signedIn, setSignedIn] = useState(() => !publicDemo && read(SESSION_KEY, true) !== false)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    write(THEME_KEY, theme)
  }, [theme])

  const setProfile = useCallback((patch) => {
    setProfileState((prev) => {
      const next = { ...prev, ...patch }
      write(PROFILE_KEY, next)
      return next
    })
  }, [])

  const setTheme = useCallback((id) => setThemeState(id), [])

  const completeSignIn = useCallback(
    (details) => {
      setProfileState((prev) => {
        const next = { ...prev, ...details }
        write(PROFILE_KEY, next)
        return next
      })
      setHasProfile(true)
      write(SESSION_KEY, true)
      setSignedIn(true)
    },
    [],
  )

  const signOut = useCallback(() => {
    if (publicDemo) return window.location.reload()
    write(SESSION_KEY, false)
    setSignedIn(false)
  }, [])

  const signIn = useCallback(() => {
    if (!publicDemo) write(SESSION_KEY, true)
    setSignedIn(true)
  }, [])

  const initials = useMemo(() => {
    const parts = String(profile.name || 'You').trim().split(/\s+/).slice(0, 2)
    return parts.map((p) => p[0]).join('').toUpperCase() || 'Y'
  }, [profile.name])

  const value = useMemo(
    () => ({ profile, setProfile, theme, setTheme, signedIn, signOut, signIn, initials, hasProfile, completeSignIn }),
    [profile, setProfile, theme, setTheme, signedIn, signOut, signIn, initials, hasProfile, completeSignIn],
  )

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
}

export function useProfile() {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider')
  return ctx
}
