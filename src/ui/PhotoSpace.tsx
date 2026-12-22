import { Link } from 'react-router-dom'
import { usePhotoSpace } from '@/app/queries'
import { SITE_BUDGET_BYTES, spaceWarning, WARN_AT } from '@/lib/photoSpace'
import { Banner } from './kit'
import { AlertIcon } from './icons'

/** Shown only when space is nearly full: this assessment (export it) or the phone (clear old ones). */
export function PhotoSpaceBanner({ siteId }: { siteId?: string }) {
  const space = usePhotoSpace()
  if (!space) return null
  const siteBytes = space.sites.find((s) => s.id === siteId)?.bytes ?? 0
  const warning = spaceWarning(siteBytes, space.ratio)
  if (!warning) return null
  const phone = warning === 'phone'
  const pct = Math.min(100, Math.floor((phone ? space.ratio : siteBytes / SITE_BUDGET_BYTES) * 100))
  return (
    <div className="mb-4" role="alert">
      <Banner tone="warn">
        <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" />
        <span className="min-w-0 flex-1">
          <strong>{phone ? 'Photo space' : 'This assessment'} is {pct}% full.</strong>{' '}
          {phone ? 'Clear photos from your oldest assessments.' : 'Export, then clear, to keep shooting.'}
        </span>
        <Link to={phone ? '/storage' : `/sites/${siteId}/export`} className="shrink-0 self-center rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white">
          {phone ? 'Free up' : 'Export'}
        </Link>
      </Banner>
    </div>
  )
}

export function PhotoSpaceMeter() {
  const space = usePhotoSpace()
  if (!space) return null
  const pct = Math.min(100, Math.floor(space.ratio * 100))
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
