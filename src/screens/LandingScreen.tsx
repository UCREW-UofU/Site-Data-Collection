import { Link, useNavigate } from 'react-router-dom'
import { useSettings } from '@/app/settings'
import { Button, IconButton } from '@/ui/kit'
import { InstallCard } from '@/ui/InstallCard'
import { MergeIcon, UserIcon } from '@/ui/icons'

/** Front door: one big path for field work, small corners for everything else. */
export function LandingScreen() {
  const navigate = useNavigate()
  const { settings } = useSettings()

  return (
    <div className="pt-safe flex min-h-dvh flex-col border-t-4 border-t-brand-500 bg-[var(--surface-2)]">
      <header className="flex items-center justify-between px-4 py-3">
        <div className="rounded bg-white p-1.5">
          <img
            src={`${import.meta.env.BASE_URL}ucrew-logo.svg`}
            width="193"
            height="44"
            alt="U-CREW — The University of Utah"
            className="h-7 w-auto"
          />
        </div>
        <Link to="/profile" aria-label="Profile" className="flex items-center gap-2">
          <span className="hidden max-w-40 truncate text-sm text-[var(--text-2)] sm:inline">
            {settings.personName || 'Set your name'}
          </span>
          <IconButton aria-label="Profile">
            <UserIcon />
          </IconButton>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="text-2xl font-semibold text-[var(--text)]">Site Collection</h1>
        <p className="mb-4 text-sm text-[var(--text-3)]">
          Photograph and tag equipment during an energy assessment.
        </p>
        <Button
          variant="primary"
          size="lg"
          className="h-20 w-full text-lg"
          onClick={() => navigate('/assessments')}
        >
          Go to assessments
        </Button>
        {!settings.personName && (
          <p className="text-xs text-[var(--text-3)]">
            Tip: add your name in{' '}
            <Link to="/profile" className="underline">
              Profile
            </Link>{' '}
            so your photos are attributed to you.
          </p>
        )}
        <InstallCard />
      </main>

      <footer className="pb-safe flex justify-end p-4">
        <Button variant="secondary" size="sm" onClick={() => navigate('/merge')}>
          <MergeIcon width={16} height={16} /> Merge (leads)
        </Button>
      </footer>
    </div>
  )
}
