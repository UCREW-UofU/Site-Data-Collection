import { useSyncExternalStore } from 'react'
import { useSites } from '@/app/queries'
import { canPromptInstall, installPlatform, promptInstall, subscribeInstall } from '@/lib/install'
import { Button, Card } from './kit'

/** Phones only, and only until the app is installed. */
export function InstallCard() {
  const canPrompt = useSyncExternalStore(subscribeInstall, canPromptInstall)
  const platform = installPlatform()
  const sites = useSites()
  if (!platform) return null
  return (
    <Card className="mt-4 w-full p-4 text-left">
      <h2 className="text-sm font-semibold">Install this app</h2>
      {platform === 'ios' ? (
        <>
          <p className="mt-1 text-xs text-[var(--text-3)]">
            Safari can delete saved photos after a week. The installed app doesn't.
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-[var(--text-2)]">
            <li>In Safari, tap <strong>Share</strong> (it may be under ⋯).</li>
            <li>Tap <strong>Add to Home Screen</strong>. Keep <strong>Open as Web App</strong> on.</li>
            <li>From now on, open it from the U-CREW icon.</li>
          </ol>
          {!!sites?.length && (
            <p className="mt-2 text-xs font-medium text-brand-500">
              Export what's here first. Assessments in Safari don't move to the installed app.
            </p>
          )}
        </>
      ) : canPrompt ? (
        <Button variant="secondary" className="mt-2 w-full" onClick={() => void promptInstall()}>
          Install
        </Button>
      ) : (
        <p className="mt-1 text-sm text-[var(--text-2)]">
          In Chrome, tap <strong>⋮</strong> → <strong>Add to Home screen</strong> → <strong>Install</strong>.
        </p>
      )}
    </Card>
  )
}
