import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useObservations, useSite, useSitePhotos, useSystems } from '@/app/queries'
import { useSettings } from '@/app/settings'
import { exportBundle } from '@/lib/bundle'
import { canShareZip, downloadFile, shareFile } from '@/lib/download'
import { EXPORT_TARGET } from '@/lib/exportTarget'
import { formatBytes, plural } from '@/lib/format'
import { updateSite } from '@/db/repo'
import { getStorageInfo } from '@/lib/storage'
import { Banner, Button, Card } from '@/ui/kit'
import { Page, TopBar } from '@/ui/nav'
import { AlertIcon, ExportIcon } from '@/ui/icons'
import { useToast } from '@/ui/toast'

type Prepared = Awaited<ReturnType<typeof exportBundle>>

export function ExportScreen() {
  const { siteId = '' } = useParams()
  const site = useSite(siteId)
  const photos = useSitePhotos(siteId) ?? []
  const observations = useObservations(siteId) ?? []
  const systems = useSystems(siteId) ?? []
  const { settings } = useSettings()
  const toast = useToast()

  const [busy, setBusy] = useState<null | 'prepare'>(null)
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const [saved, setSaved] = useState<{ filename: string; confirmed: boolean } | null>(null)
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

  const markExported = async (filename: string) => {
    await updateSite(siteId, { lastExportedAt: new Date().toISOString() })
    setLastExport(filename)
    const info = await getStorageInfo()
    if (info.ratio && info.ratio > 0.8) {
      toast.show('Storage is getting full — safe to delete this site after merge', 'error')
    }
  }

  // Step 1: build the ZIP. Slow for big visits, so it is its own tap; step 2 shares it
  // from a fresh tap (browsers only allow the share sheet right after a tap).
  const prepare = async () => {
    setBusy('prepare')
    setSaved(null)
    try {
      setPrepared(await exportBundle(siteId, device))
    } catch (err) {
      console.error(err)
      toast.show('Could not prepare the bundle', 'error')
    } finally {
      setBusy(null)
    }
  }

  const shareSheet = !!prepared && canShareZip(prepared.blob, prepared.filename)

  // Step 2a (iPhone/iPad): native share sheet -> OneDrive.
  const share = async () => {
    if (!prepared) return
    const how = await shareFile(prepared.blob, prepared.filename, `${site?.code ?? 'Site'} — bundle`)
    if (how === 'cancelled') {
      toast.show('Not shared — not marked as exported')
    } else if (how === 'shared') {
      toast.show(`Shared ${plural(prepared.photoCount, 'photo')} — check ${EXPORT_TARGET} in OneDrive`)
      await markExported(prepared.filename)
    } else {
      save() // the browser refused to share this file; fall back to saving it
    }
  }

  // Step 2b (Android, or share refused): save the ZIP to the phone; student uploads it.
  const save = () => {
    if (!prepared) return
    downloadFile(prepared.blob, prepared.filename)
    setSaved({ filename: prepared.filename, confirmed: false })
  }

  const confirmUploaded = async () => {
    if (!saved) return
    await markExported(saved.filename)
    setSaved({ ...saved, confirmed: true })
    toast.show('Marked as exported')
  }

  return (
    <Page
      siteId={siteId}
      topBar={<TopBar title="Export bundle" back={`/sites/${siteId}/dashboard`} />}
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

        <div className="flex flex-col gap-3">
          <p className="text-sm text-[var(--text-2)]">
            Upload the ZIP to OneDrive → <strong>{EXPORT_TARGET}</strong>. <strong>DO NOT UNZIP.</strong>
          </p>
          <Button
            variant={prepared ? 'secondary' : 'primary'}
            size="lg"
            className="w-full"
            onClick={prepare}
            disabled={busy !== null || observations.length === 0}
          >
            {busy === 'prepare' ? 'Packaging…' : prepared ? 'Rebuild bundle' : '1. Prepare bundle'}
          </Button>
          {prepared && (
            <p className="text-center text-xs text-[var(--text-3)]">
              Ready: {plural(prepared.photoCount, 'photo')}, {formatBytes(prepared.blob.size)} ·{' '}
              <span className="font-mono">{prepared.filename}</span>
            </p>
          )}
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={shareSheet ? share : save}
            disabled={!prepared || busy !== null}
          >
            <ExportIcon width={20} height={20} />
            {shareSheet ? '2. Share to OneDrive' : '2. Save ZIP to phone'}
          </Button>

          {saved && (
            <Card className="p-4">
              <h3 className="text-sm font-semibold">{saved.confirmed ? 'Marked as exported' : 'Now upload it to OneDrive'}</h3>
              {!saved.confirmed && (
                <>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-[var(--text-2)]">
                    <li>Open the <strong>OneDrive</strong> app and tap <strong>+</strong> → <strong>Upload</strong>.</li>
                    <li>Pick <span className="font-mono break-all">{saved.filename}</span> (look in Downloads).</li>
                    <li>Choose <strong>{EXPORT_TARGET}</strong> and upload.</li>
                  </ol>
                  <Button variant="primary" size="md" className="mt-3 w-full" onClick={confirmUploaded}>
                    I uploaded it
                  </Button>
                </>
              )}
            </Card>
          )}

          <details className="rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--text-2)]">
            <summary className="cursor-pointer font-medium">First time or don't see OneDrive?</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Install the <strong>OneDrive</strong> app and sign in with your University of Utah account.</li>
              <li>
                iPhone: open <strong>Files</strong> → Browse → ⋯ → Edit and turn on <strong>OneDrive</strong>.
                In the share sheet, scroll the app row → More, and turn on OneDrive.
              </li>
              <li>Open OneDrive and check you can open <strong>{EXPORT_TARGET}</strong>. If not, ask your lead for access.</li>
            </ol>
          </details>
          {lastExport && (
            <p className="text-center text-xs text-[var(--text-3)]">
              Last exported: <span className="font-mono">{lastExport}</span>
            </p>
          )}
        </div>

        <p className="px-2 text-center text-xs text-[var(--text-3)]">
          The bundle is a single ZIP of your observations, notes and photos.
          It stays on your device until you upload it.
        </p>
      </div>
    </Page>
  )
}
