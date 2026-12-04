import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useObservations, useSite, useSitePhotos, useSystems } from '@/app/queries'
import { useSettings } from '@/app/settings'
import { exportBundle } from '@/lib/bundle'
import { saveOrShare } from '@/lib/download'
import { formatBytes, plural } from '@/lib/format'
import { updateSite } from '@/db/repo'
import { getStorageInfo } from '@/lib/storage'
import { Banner, Button, Card } from '@/ui/kit'
import { Page, TopBar } from '@/ui/nav'
import { AlertIcon, ExportIcon } from '@/ui/icons'
import { useToast } from '@/ui/toast'

export function ExportScreen() {
  const { siteId = '' } = useParams()
  const site = useSite(siteId)
  const photos = useSitePhotos(siteId) ?? []
  const observations = useObservations(siteId) ?? []
  const systems = useSystems(siteId) ?? []
  const { settings } = useSettings()
  const toast = useToast()

  const [busy, setBusy] = useState<null | 'export'>(null)
  const [lastExport, setLastExport] = useState<string | null>(null)

  const mineObs = observations.filter((o) => o.deviceId === settings.deviceId)
  const otherObs = observations.length - mineObs.length
  const approxBytes = photos.reduce(
    (n, p) => n + p.image.size + (p.thumb?.size ?? 0) + (p.original?.size ?? 0),
    0,
  )
  const activeSystems = systems.filter((s) => s.active).length

  const device = {
    id: settings.deviceId,
    label: settings.deviceLabel,
    person: settings.personName,
  }

  const runExport = async () => {
    setBusy('export')
    try {
      const { blob, filename, photoCount, observationCount } = await exportBundle(siteId, device)
      const how = await saveOrShare(blob, filename, `${site?.code ?? 'Site'} — bundle`)
      if (how === 'cancelled') {
        toast.show('Export cancelled — not marked as exported')
        return
      }
      await updateSite(siteId, { lastExportedAt: new Date().toISOString() })
      setLastExport(filename)
      toast.show(
        how === 'shared'
          ? `Shared ${plural(observationCount, 'observation')}, ${plural(photoCount, 'photo')}`
          : `Downloaded ${filename}`,
      )
      const info = await getStorageInfo()
      if (info.ratio && info.ratio > 0.8) {
        toast.show('Storage is getting full — safe to delete this site after merge', 'error')
      }
    } catch (err) {
      console.error(err)
      toast.show('Export failed', 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Page
      siteId={siteId}
      topBar={<TopBar title="Export to lead" back={`/sites/${siteId}/dashboard`} />}
    >
      <div className="flex flex-col gap-4">
        <Card className="p-4">
          <h2 className="text-sm font-semibold">{site?.name || site?.code}</h2>
          <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-[var(--text-3)]">Observations</dt>
            <dd className="text-right font-medium">{observations.length}</dd>
            <dt className="text-[var(--text-3)]">— recorded by you</dt>
            <dd className="text-right">{mineObs.length}</dd>
            {otherObs > 0 && (
              <>
                <dt className="text-[var(--text-3)]">— from imported bundles</dt>
                <dd className="text-right">{otherObs}</dd>
              </>
            )}
            <dt className="text-[var(--text-3)]">Photos</dt>
            <dd className="text-right">{photos.length}</dd>
            <dt className="text-[var(--text-3)]">Active systems</dt>
            <dd className="text-right">{activeSystems}</dd>
            <dt className="text-[var(--text-3)]">Approx. size</dt>
            <dd className="text-right">{formatBytes(approxBytes)}</dd>
          </dl>
        </Card>

        {!settings.personName && (
          <Banner tone="warn">
            <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" />
            <span>
              Set your name in Settings first — otherwise your observations merge
              as “{settings.deviceLabel}”.
            </span>
          </Banner>
        )}

        {/* Manual export */}
        <div>
          <p className="mb-3 text-sm text-[var(--text-2)]">
            Send the ZIP file directly to your team lead. <strong>DO NOT UNZIP.</strong>
          </p>
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={runExport}
            disabled={busy !== null || observations.length === 0}
          >
            <ExportIcon width={20} height={20} />
            {busy === 'export' ? 'Packaging…' : 'Export my bundle'}
          </Button>
          {lastExport && (
            <p className="mt-2 text-center text-xs text-[var(--text-3)]">
              Last export: <span className="font-mono">{lastExport}</span>
            </p>
          )}
        </div>

        <p className="px-2 text-center text-xs text-[var(--text-3)]">
          The bundle is a single ZIP of your observations, notes and photos.
          It stays on your device until you send it.
        </p>
      </div>
    </Page>
  )
}
