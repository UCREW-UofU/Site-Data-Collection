import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePhotoSpace } from '@/app/queries'
import { clearExportedPhotos, type SiteUsage } from '@/db/repo'
import { formatBytes, formatDate, plural } from '@/lib/format'
import { Button, Card, EmptyState } from '@/ui/kit'
import { Page, TopBar } from '@/ui/nav'
import { ClearPhotosSheet } from '@/ui/ClearPhotosSheet'
import { PhotoSpaceMeter } from '@/ui/PhotoSpace'
import { useToast } from '@/ui/toast'

/** Oldest assessments first: clear the photos if they are exported, otherwise export them. */
export function StorageScreen() {
  const space = usePhotoSpace()
  const navigate = useNavigate()
  const toast = useToast()
  const [target, setTarget] = useState<SiteUsage | null>(null)

  const clear = async () => {
    if (!target?.clearable) return
    const n = await clearExportedPhotos(target.id, target.clearable.part)
    setTarget(null)
    toast.show(`Cleared ${plural(n, 'photo')}`)
  }

  return (
    <Page topBar={<TopBar title="Free up space" back={() => navigate(-1)} />}>
      <div className="flex flex-col gap-4">
        <Card className="p-4">
          <PhotoSpaceMeter />
          <p className="mt-2 text-xs text-[var(--text-3)]">
            Clearing removes full-size photos only. Notes, counts and small previews stay.
          </p>
        </Card>
        {space && space.sites.length === 0 && <EmptyState title="Nothing to clear" />}
        {space && space.sites.length > 0 && (
          <section>
            <h1 className="mb-2 text-lg font-semibold">Oldest first</h1>
            <ul className="flex flex-col gap-2">
              {space.sites.map((s) => (
                <li key={s.id}>
                  <Card className="flex items-center gap-3 p-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold">{s.name}</p>
                      <p className="text-xs text-[var(--text-3)]">
                        {formatDate(s.date)} · {plural(s.photos, 'photo')} · {formatBytes(s.bytes)}
                      </p>
                      <p className={`mt-1 text-xs font-medium ${s.clearable ? 'text-[var(--text-3)]' : 'text-brand-500'}`}>
                        {s.clearable ? 'Exported' : 'Has photos not exported yet'}
                      </p>
                    </div>
                    {s.clearable ? (
                      <Button className="shrink-0" onClick={() => setTarget(s)}>Clear</Button>
                    ) : (
                      <Button className="shrink-0" onClick={() => navigate(`/sites/${s.id}/export`)}>Export</Button>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <ClearPhotosSheet
        open={target !== null}
        count={target?.photos ?? 0}
        filename={target?.clearable?.filename}
        onClose={() => setTarget(null)}
        onClear={clear}
      />
    </Page>
  )
}
