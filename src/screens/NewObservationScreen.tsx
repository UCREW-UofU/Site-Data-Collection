import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useSystem } from '@/app/queries'
import { useSettings } from '@/app/settings'
import { capturePhoto, type CapturedPhoto } from '@/app/capture'
import { addPhoto, createObservation, deleteObservation } from '@/db/repo'
import { backupMode, downloadBackup, shareBackup } from '@/lib/photoBackup'
import { plural } from '@/lib/format'
import { Banner, Button, TextArea, TextField } from '@/ui/kit'
import { Page, TopBar } from '@/ui/nav'
import { Thumb } from '@/ui/Thumb'
import { AlertIcon, XIcon } from '@/ui/icons'
import { AddPhotoControls, type PhotoSource } from '@/ui/AddPhotoControls'
import { PhotoViewer } from '@/ui/PhotoViewer'
import { useToast } from '@/ui/toast'
import { systemObservationExample } from '@/lib/systems'

export function NewObservationScreen() {
  const { siteId = '', systemId = '' } = useParams()
  const system = useSystem(systemId)
  const nameExample = systemObservationExample(system)
  const { settings } = useSettings()
  const toast = useToast()
  const navigate = useNavigate()
  const [viewing, setViewing] = useState<number | null>(null)

  const [photos, setPhotos] = useState<(CapturedPhoto & { toBackUp?: File })[]>([])
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [processing, setProcessing] = useState(false)

  const addFile = async (file: File, source: PhotoSource) => {
    const backup = source === 'camera' && settings.backupPhotos ? backupMode() : 'none'
    if (backup === 'download') downloadBackup(file)
    const shot = await capturePhoto(file, settings)
    setPhotos((previous) => [...previous, { ...shot, capturedAt: shot.capturedAt ?? new Date(file.lastModified).toISOString(), toBackUp: backup === 'share' ? file : undefined }])
  }

  const removeAt = (i: number) => {
    setViewing(null)
    setPhotos((p) => p.filter((_, j) => j !== i))
  }

  const save = async () => {
    if (!name.trim() || processing || busy) return
    setBusy(true)
    // iPhone only opens the share sheet right after a tap, so ask before the first await.
    const files = photos.flatMap((p) => (p.toBackUp ? [p.toBackUp] : []))
    if (files.length) void shareBackup(files)
    let savedId: string | null = null
    try {
      const obs = await createObservation({ siteId, systemId, name, note })
      savedId = obs.id
      for (const shot of photos) {
        await addPhoto({
          observationId: obs.id,
          siteId,
          systemId,
          image: shot.image,
          thumb: shot.thumb,
          original: shot.original,
          width: shot.width,
          height: shot.height,
          decoded: shot.decoded,
          capturedAt: shot.capturedAt,
          gps: shot.gps,
        })
      }
      toast.show(`Saved to ${system?.name ?? 'system'}`)
      navigate(`/sites/${siteId}/dashboard`)
    } catch (err) {
      console.error(err)
      // Never leave half an observation behind; everything is still on screen to retry.
      if (savedId) await deleteObservation(savedId).catch(() => {})
      toast.show('Not saved. Your phone may be out of space. Free some up, then tap Save again.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const cancel = () => navigate(`/sites/${siteId}/board`)

  return (
    <Page
      topBar={
        <TopBar
          title="New observation"
          subtitle={system?.name}
          back={cancel}
          onLogoClick={(e) => {
            const dirty = photos.length > 0 || name.trim() || note.trim()
            if (dirty && !window.confirm('Discard this observation? Unsaved photos will be lost.')) {
              e.preventDefault()
            }
          }}
        />
      }
    >
        <div className="flex flex-col gap-4">
          <AddPhotoControls photoCount={photos.length} onFile={addFile} onProcessingChange={setProcessing} disabled={busy} />
          {photos.length > 0 && <div>
            <p className="mb-1.5 text-[13px] font-medium text-[var(--text-2)]">
              {plural(photos.length, 'photo')}
              {processing && ' · processing…'}
            </p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {photos.map((p, i) => (
                <div key={i} className="relative aspect-square">
                  <button type="button" onClick={() => setViewing(i)} className="block h-full w-full" aria-label={`View photo ${i + 1}`}>
                    <Thumb blob={p.thumb ?? p.image} className="h-full w-full" alt="" />
                  </button>
                  <button
                    onClick={() => removeAt(i)}
                    className="absolute right-1 top-1 rounded-full bg-black/55 p-1 text-white backdrop-blur-sm"
                    aria-label="Remove photo"
                  >
                    <XIcon width={13} height={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>}

          {photos.some((p) => !p.decoded) && (
            <Banner tone="warn">
              <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" />
              <span>
                One photo's format couldn't be resized in-browser (often iPhone
                HEIC). The original is kept; its thumbnail is unavailable.
              </span>
            </Banner>
          )}

          <TextField
            label="Name"
            hint={`Name the equipment, e.g. “${nameExample}”.`}
            placeholder={nameExample}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <TextArea
            label="Notes"
            placeholder="Equipment purpose and observations"
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          <div className="sticky bottom-2 flex gap-2">
            <Button variant="ghost" onClick={cancel} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="lg"
              className="flex-1"
              disabled={busy || processing || !name.trim()}
              onClick={save}
            >
              {busy ? 'Saving…' : 'Save observation'}
            </Button>
          </div>
        </div>
      {viewing !== null && photos[viewing] && (
        <PhotoViewer blob={photos[viewing].image} title={`Photo ${viewing + 1} of ${photos.length}`} onClose={() => setViewing(null)} />
      )}
    </Page>
  )
}
