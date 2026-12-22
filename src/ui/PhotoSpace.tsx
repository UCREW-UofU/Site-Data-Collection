import { Link } from 'react-router-dom'
import { usePhotoSpace } from '@/app/queries'
import { WARN_AT } from '@/lib/photoSpace'
import { Banner } from './kit'
import { AlertIcon } from './icons'

/** Shown only when photo space is nearly full. Points at the site holding the most photos. */
export function PhotoSpaceBanner({ siteId }: { siteId: string }) {
  const space = usePhotoSpace()
  if (!space || space.ratio < WARN_AT || !space.biggest) return null
  const pct = Math.min(100, Math.floor(space.ratio * 100))
  const elsewhere = space.biggest.id !== siteId
  return (
    <div className="mb-4" role="alert">
      <Banner tone="warn">
        <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" />
        <span className="min-w-0 flex-1">
          <strong>Photo space {pct}% full.</strong> Export, then clear, to keep shooting.
          {elsewhere && <> Most of it is in “{space.biggest.name}”.</>}
        </span>
        <Link to={`/sites/${space.biggest.id}/export`} className="shrink-0 self-center rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white">
          Export
        </Link>
      </Banner>
    </div>
  )
}

export function PhotoSpaceMeter() {
  const space = usePhotoSpace()
  if (!space) return null
  const pct = Math.min(100, Math.round(space.ratio * 100))
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-[var(--text-2)]">{space.photos} full photos on this phone</span>
        <span className="text-[var(--text-3)]">{pct}% full</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-3)]" role="progressbar" aria-label="Photo space used" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full ${space.ratio >= WARN_AT ? 'bg-amber-500' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
