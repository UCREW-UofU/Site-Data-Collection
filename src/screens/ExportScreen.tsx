import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useObservations, useSite, useSiteExportStatus, useSitePhotos } from '@/app/queries'
import { useSettings } from '@/app/settings'
import { clearExportedPhotos, recordExport } from '@/db/repo'
import type { ExportRecord } from '@/db/types'
import { exportBundle } from '@/lib/bundle'
import { canShareZip, downloadFile, shareFile } from '@/lib/download'
import { clearedExports, nextPart, openExport } from '@/lib/exportParts'
import { EXPORT_TARGET } from '@/lib/exportTarget'
import { formatBytes, formatDateTime, plural } from '@/lib/format'
import { Banner, Button, Card } from '@/ui/kit'
import { Page, TopBar } from '@/ui/nav'
import { Sheet } from '@/ui/Sheet'
import { AlertIcon, ExportIcon } from '@/ui/icons'
import { useToast } from '@/ui/toast'

type Prepared = Awaited<ReturnType<typeof exportBundle>>

export function ExportScreen() {
  const { siteId = '' } = useParams()
  const site = useSite(siteId)
  const photos = useSitePhotos(siteId) ?? []
  const observations = useObservations(siteId) ?? []
  const status = useSiteExportStatus()?.get(siteId)
  const { settings } = useSettings()
  const toast = useToast()

  const [busy, setBusy] = useState(false)
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  const onPhone = photos.filter((p) => p.image)
  const bytes = onPhone.reduce((n, p) => n + (p.image?.size ?? 0) + (p.original?.size ?? 0), 0)
  const part = nextPart(site)
  const latest = openExport(site)
  const history = clearedExports(site)
  // Only offer to clear photos that are both in a confirmed ZIP and still on the phone.
  const sent = new Set(latest?.confirmed ? latest.photoIds : [])
  const clearable = onPhone.filter((p) => sent.has(p.id)).length
  const upToDate = status?.state === 'exported' && clearable === onPhone.length
  const [again, setAgain] = useState(false)
  const showSteps = !upToDate || again

  // Step 1: build the ZIP. Slow for big visits, so it is its own tap; step 2 shares it
  // from a fresh tap (browsers only allow the share sheet right after a tap).
  const prepare = async () => {
    setBusy(true)
    try {
      setPrepared(
        await exportBundle(siteId, {
          id: settings.deviceId,
          label: settings.deviceLabel,
          person: settings.personName,
        }),
      )
    } catch (err) {
      console.error(err)
      toast.show('Could not prepare the export', 'error')
    } finally {
      setBusy(false)
    }
  }

  const [shareSheet] = useState(() => canShareZip(new Blob(['x'], { type: 'application/zip' }), 'test.zip'))

  // Step 2a (iPhone/iPad): native share sheet.
  const share = async () => {
    if (!prepared) return
    const how = await shareFile(prepared.blob, prepared.record.filename)
    if (how === 'cancelled') return toast.show('Not shared, so not marked as exported')
    if (how === 'failed') return save() // the browser refused this file; save it instead
    await recordExport(siteId, { ...prepared.record, confirmed: true })
    setPrepared(null)
    setAgain(false)
    toast.show('Exported')
  }

  // Step 2b (Android, laptops, or share refused): save the ZIP; the student uploads it. Recorded
  // before the download starts so the "I uploaded it" step survives leaving the app to open OneDrive.
  const save = async () => {
    if (!prepared) return
    await recordExport(siteId, prepared.record)
    downloadFile(prepared.blob, prepared.record.filename)
    setPrepared(null)
    setAgain(false)
  }

  const confirmUploaded = async (rec: ExportRecord) => {
    await recordExport(siteId, { ...rec, confirmed: true })
    toast.show('Marked as exported')
  }

  const clear = async () => {
    if (!latest) return
    setConfirmClear(false)
    const n = await clearExportedPhotos(siteId, latest.part)
    setPrepared(null)
    toast.show(`Cleared ${plural(n, 'photo')}. Keep going!`)
  }

  return (
    <Page
      siteId={siteId}
      topBar={<TopBar title="Export" subtitle={site?.name || site?.code} back={`/sites/${siteId}/dashboard`} />}
    >
      <div className="flex flex-col gap-4">
        {!settings.personName && (
          <Banner tone="warn">
            <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" />
            <span>
              Set your name in Profile first. Otherwise your work is labeled “{settings.deviceLabel}”.
            </span>
          </Banner>
        )}

        <Card className="p-4">
          <p className="text-sm font-semibold">
            {upToDate
              ? 'Everything is exported'
              : `${plural(onPhone.length, 'photo')} to export${part > 1 ? ` · part ${part}` : ''}`}
          </p>
          <p className="mt-1 text-xs text-[var(--text-3)]">
            {plural(observations.length, 'observation')} on this site
            {onPhone.length > 0 && ` · about ${formatBytes(bytes)}`}
          </p>

          {upToDate && !again && clearable > 0 && (
            <button className="mt-2 text-sm text-[var(--text-2)] underline" onClick={() => setAgain(true)}>
              Export again
            </button>
          )}
          {showSteps && (
            <div className="mt-4 flex flex-col gap-3">
              <Button
                variant={prepared ? 'secondary' : 'primary'}
                size="lg"
                className="w-full"
                onClick={prepare}
                disabled={busy || observations.length === 0}
              >
                {busy ? 'Packaging…' : prepared ? 'Rebuild ZIP' : '1. Prepare ZIP'}
              </Button>
              {prepared && (
                <p className="break-words text-center text-xs text-[var(--text-3)]">
                  Ready: {prepared.record.filename} ({formatBytes(prepared.record.bytes)})
                </p>
              )}
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                onClick={shareSheet ? share : save}
                disabled={!prepared || busy}
              >
                <ExportIcon width={20} height={20} />
                {shareSheet ? '2. Share or Save to Files' : '2. Save ZIP to this device'}
              </Button>
              <p className="text-center text-xs text-[var(--text-3)]">
                Goes in OneDrive → <strong>{EXPORT_TARGET}</strong>. Don't unzip it.
              </p>
            </div>
          )}
        </Card>

        {latest && !latest.confirmed && (
          <Card className="p-4">
            <h2 className="text-sm font-semibold">Now upload it to OneDrive</h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-[var(--text-2)]">
              <li>Open <strong>OneDrive</strong> and tap <strong>+</strong> → <strong>Upload</strong>.</li>
              <li>Pick <strong className="break-words">{latest.filename}</strong> from Downloads.</li>
              <li>Put it in <strong>{EXPORT_TARGET}</strong>.</li>
            </ol>
            <Button variant="primary" className="mt-3 w-full" onClick={() => confirmUploaded(latest)}>
              I uploaded it
            </Button>
          </Card>
        )}

        {latest && clearable > 0 && (
          <Card className="p-4">
            <h2 className="text-sm font-semibold">Need more space?</h2>
            <p className="mt-1 text-sm text-[var(--text-2)]">
              Clear the {plural(clearable, 'photo')} you just exported. Your observations, notes,
              counts and small previews stay, and you can keep adding.
            </p>
            <Button variant="secondary" className="mt-3 w-full" onClick={() => setConfirmClear(true)}>
              Clear exported photos
            </Button>
          </Card>
        )}

        {history.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-semibold">Exported and cleared</h2>
            <ul className="flex flex-col gap-2">
              {history.map((e) => (
                <li key={e.part}>
                  <Card className="px-4 py-3 text-sm">
                    <p className="font-medium">Part {e.part} · {plural(e.photoCount, 'photo')}</p>
                    <p className="break-words text-xs text-[var(--text-3)]">
                      {formatDateTime(e.exportedAt)} · {e.filename}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        )}

        <details className="rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--text-2)]">
          <summary className="cursor-pointer font-medium">No signal, or don't see OneDrive?</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              <strong>No signal:</strong> save the ZIP to the phone itself (iPhone: Save to Files → On My
              iPhone; Android: Downloads). Upload it from the OneDrive app once you're back online.
            </li>
            <li>
              <strong>First time:</strong> install OneDrive, sign in with your University of Utah account
              and check you can open {EXPORT_TARGET}. If not, ask your lead for access.
            </li>
          </ul>
        </details>
      </div>

      <Sheet
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Is the ZIP safe?"
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setConfirmClear(false)}>Not yet</Button>
            <Button variant="primary" className="flex-1" onClick={clear}>
              Yes, clear {plural(clearable, 'photo')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-2)]">
          Open OneDrive (or Files, if you're offline) and check that{' '}
          <strong className="break-words">{latest?.filename}</strong> is there. After clearing, that ZIP
          has the only full-size copy from this app.
        </p>
      </Sheet>
    </Page>
  )
}
