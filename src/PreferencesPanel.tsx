import { createContext, useContext, useLayoutEffect } from 'react'
import { Settings2, Monitor, Sun, Moon } from 'lucide-react'
import {
  type Appearance, type Preferences, type RestSeconds,
  normalizePreferences, REST_OPTIONS,
} from './preferences'
import './preferences.css'

/** Apply only this account's own saved preference. Clear it on account switch
 * or sign-out so another account never inherits the previous appearance. */
export const PreferencesContext = createContext(normalizePreferences(undefined))
export const usePreferences = () => useContext(PreferencesContext)

export function useAppearance(appearance?: Appearance) {
  useLayoutEffect(() => {
    const root = document.documentElement
    const theme = normalizePreferences({ appearance }).appearance
    const meta = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')]
    const previous = meta.map((tag) => tag.content)
    if (theme === 'system') root.removeAttribute('data-theme')
    else {
      root.setAttribute('data-theme', theme)
      // Override both system-media fallback tags while a manual preference
      // is active; OS appearance remains automatic if the choice is system.
      meta.forEach((tag) => { tag.content = theme === 'dark' ? '#101114' : '#f1f4ef' })
    }
    return () => {
      root.removeAttribute('data-theme')
      meta.forEach((tag, index) => { tag.content = previous[index] })
    }
  }, [appearance])
}

type Props = {
  preferences?: Partial<Preferences>
  change: (value: Preferences) => void
}
const themes = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
] as const

export function PreferencesPanel({ preferences, change }: Props) {
  const value = normalizePreferences(preferences)
  const set = <Key extends keyof Preferences>(key: Key, next: Preferences[Key]) =>
    change({ ...value, [key]: next })
  return (
    <section className="card preferencesPanel" aria-label="Appearance and workout preferences">
      <h2><Settings2 aria-hidden="true" /> Preferences</h2>
      <p>Customize how GymQuest looks and how training values are displayed.</p>
      <fieldset>
        <legend>Appearance</legend>
        <div className="preferenceChoices preferenceThemes">
          {themes.map(({value: theme, label, icon: Icon}) => (
            <button key={theme} type="button" className="secondary"
              aria-pressed={value.appearance === theme} onClick={() => set('appearance', theme)}>
              <Icon aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Weight</legend>
        <div className="preferenceChoices">
          <button type="button" className="secondary" aria-pressed={value.weightUnit === 'kg'}
            onClick={() => set('weightUnit', 'kg')}>Kilograms (kg)</button>
          <button type="button" className="secondary" aria-pressed={value.weightUnit === 'lb'}
            onClick={() => set('weightUnit', 'lb')}>Pounds (lb)</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Distance</legend>
        <div className="preferenceChoices">
          <button type="button" className="secondary" aria-pressed={value.distanceUnit === 'km'}
            onClick={() => set('distanceUnit', 'km')}>Kilometres (km)</button>
          <button type="button" className="secondary" aria-pressed={value.distanceUnit === 'mi'}
            onClick={() => set('distanceUnit', 'mi')}>Miles (mi)</button>
        </div>
      </fieldset>
      <label className="preferenceRest">
        <span>Default rest timer</span>
        <select value={value.restSeconds} onChange={(event) => set('restSeconds', Number(event.target.value) as RestSeconds)}>
          {REST_OPTIONS.map((seconds) =>
            <option value={seconds} key={seconds}>{seconds ? seconds + ' seconds' : 'Off'}</option>)}
        </select>
      </label>
      <label className="row preferenceHaptics"><span>Set completion haptics</span><input type="checkbox" checked={value.haptics} onChange={e=>set('haptics',e.target.checked)}/></label>
      <small>Your preferences are saved for this account on this device. Switching units does not change your saved workout values.</small>
    </section>
  )
}
