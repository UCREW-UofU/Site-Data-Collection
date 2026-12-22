import { isAndroid } from './download'
import { isIOS } from './photoBackup'

/** Chrome fires this when the site can be installed; keep it for our own Install button. */
type InstallEvent = Event & { prompt: () => Promise<unknown> }
let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Call once at startup; the event can fire before React renders. */
export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    emit()
  })
}

export const subscribeInstall = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export const canPromptInstall = () => deferred !== null

export async function promptInstall() {
  const e = deferred
  deferred = null // the event works once
  await e?.prompt()
  emit()
}

export const isInstalled = () =>
  window.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

export const installPlatform = (): 'ios' | 'android' | null =>
  isInstalled() ? null : isIOS() ? 'ios' : isAndroid() ? 'android' : null
