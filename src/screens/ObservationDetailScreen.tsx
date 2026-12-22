import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useObservation, useObservationPhotos, useSystems } from '@/app/queries'
import { useSettings } from '@/app/settings'
import { capturePhoto } from '@/app/capture'
import {
  addPhoto,
  deleteObservation,
  deletePhoto,
  updateObservation,
} from '@/db/repo'
import { formatDateTime, plural } from '@/lib/format'
import { backupMode, downloadBackup, shareBackup } from '@/lib/photoBackup'
import { Button, Card, Select, TextArea, TextField } from '@/ui/kit'
import { Page, TopBar } from '@/ui/nav'
import { Thumb } from '@/ui/Thumb'
import { TrashIcon, XIcon } from '@/ui/icons'
import { useToast } from '@/ui/toast'
import type { Nameplate } from '@/lib/equipment'
import { NameplateFields } from '@/ui/NameplateFields'
import { PhotoViewer } from '@/ui/PhotoViewer'
import { AddPhotoControls, type PhotoSource } from '@/ui/AddPhotoControls'

export function ObservationDetailScreen() {
  const { siteId = '', observationId = '' } = useParams()
  const observation = useObservation(observationId)
  const photos = useObservationPhotos(observationId)
  const systems = useSystems(siteId) ?? []
  const { settings } = useSettings()
  const toast = useToast()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [nameplate, setNameplate] = useState<Nameplate | undefined>()
  const [systemId, setSystemId] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [viewingPhotoId, setViewingPhotoId] = useState<string | null>(null)
  const [toBackUp, setToBackUp] = useState<File[]>([])
  const viewingPhoto = photos?.find((photo) => photo.id === viewingPhotoId)

  useEffect(() => {
    if (observation && !loaded) {
      setName(observation.name)
      setNote(observation.note)
      setNameplate(observation.nameplate)
      setSystemId(observation.systemId)
      setLoaded(true)
    }
  }, [observation, loaded])

  if (observation === undefined) {
    return (
      <Page topBar={<TopBar title="Observation" back={`/sites/${siteId}/dashboard`} />}>
        <div className="py-16 text-center text-[var(--text-3)]">Loading…</div>
      </Page>
    )
  }
  if (observation === null) {
    return (
      <Page topBar={<TopBar title="Observation" back={`/sites/${siteId}/dashboard`} />}>
        <p className="py-16 text-center text-[var(--text-3)]">Not found.</p>
      </Page>
    )
  }

  const onPhone = (photos ?? []).filter((p) => p.image)
  const cleared = (photos ?? []).filter((p) => !p.image)

  const dirty =
    name !== observation.name ||
    note !== observation.note ||
    JSON.stringify(nameplate) !== JSON.stringify(observation.nameplate) ||
    systemId !== observation.systemId

  const savePhoto = async (file: File, source: PhotoSource) => {
    const backup = source === 'camera' && settings.backupPhotos ? backupMode() : 'none'
    if (backup === 'download') downloadBackup(file)
    const shot = await capturePhoto(file, settings)
    if (backup === 'share') setToBackUp((prev) => [...prev, file])
    await addPhoto({
      observationId,
      siteId,
      systemId: observation.systemId,
      ...shot,
      capturedAt: shot.capturedAt ?? new Date(file.lastModified).toISOString(),
    })
  }

  const backUp = async () => {
    if ((await shareBackup(toBackUp)) === 'shared') setToBackUp([])
  }

  const saveChanges = async () => {
    if (!name.trim()) return
    setBusy(true)
    try {
      await updateObservation(observationId, { name: name.trim(), note: note.trim(), systemId, nameplate })
      toast.show('Saved')
      navigate(`/sites/${siteId}/dashboard`)
    } finally {
      setBusy(false)
    }
  }

  const removeObservation = async () => {
    const sent = cleared.length ? ' Photos already exported stay in that ZIP.' : ''
    if (!confirm(`Delete "${observation.name}" and its ${photos?.length ?? 0} photo(s)?${sent}`)) return
    await deleteObservation(observationId)
    toast.show('Observation deleted')
    navigate(`/sites/${siteId}/dashboard`)
  }

  const removePhoto = async (id: string) => {
    if (confirm('Delete this photo?')) await deletePhoto(id)
  }

  return (
    <Page
      topBar={
        <TopBar
          title={observation.name}
          subtitle={`${observation.capturedBy} · ${formatDateTime(observation.updatedAt)}`}
          back={`/sites/${siteId}/dashboard`}
          right={
            <Button variant="ghost" onClick={removeObservation} aria-label="Delete">
              <TrashIcon />
            </Button>
          }
        />
      }
    >
      <div className="mb-4 flex flex-col gap-3">
        {cleared.length > 0 && (
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-[var(--text-2)]">
              {plural(cleared.length, 'photo')} already exported
            </p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {cleared.map((p) => (
                <Thumb key={p.id} blob={p.thumb} className="aspect-square w-full" alt={`Exported photo of ${observation.name}`} />
              ))}
            </div>
          </div>
        )}
        {onPhone.map((p) => (
          <Card key={p.id} className="relative overflow-hidden">
            <button type="button" onClick={() => setViewingPhotoId(p.id)} className="block w-full text-left" aria-label={`Expand photo ${onPhone.indexOf(p) + 1} of ${observation.name}`}>
              <Thumb blob={p.image} className="max-h-[55vh] w-full object-contain" rounded="rounded-2xl" alt={`Photo of ${observation.name}`} />
              <span className="block px-3 py-2 text-xs text-[var(--text-2)]">Tap photo to expand</span>
            </button>
            <button
              onClick={() => removePhoto(p.id)}
              className="absolute right-2 top-2 rounded-full bg-black/50 p-1.5 text-white backdrop-blur-sm"
              aria-label="Delete photo"
            >
              <XIcon width={15} height={15} />
            </button>
            {!p.decoded && (
              <div className="bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                Stored as original (not resized in-browser).
              </div>
            )}
          </Card>
        ))}

        <AddPhotoControls photoCount={photos?.length ?? 0} onFile={savePhoto} onProcessingChange={setProcessing} successMessage="Photo added" size="md" />
        {toBackUp.length > 0 && (
          <Button variant="secondary" onClick={backUp} disabled={processing}>
            Save {plural(toBackUp.length, 'photo')} to camera roll
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <TextField
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {nameplate && <NameplateFields systemKey={systems.find((s) => s.id === systemId)?.defaultKey || ''} value={nameplate} onChange={setNameplate} />}
        <TextArea
          label="Notes"
          placeholder="Equipment purpose and observations"
          rows={4}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <Select
          label="System"
          value={systemId}
          onChange={(e) => setSystemId(e.target.value)}
        >
          {systems.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {!s.active ? ' (off)' : ''}
            </option>
          ))}
        </Select>
      </div>

      <div className="sticky bottom-2 mt-5 flex gap-2">
        <Button variant="ghost" onClick={() => navigate(`/sites/${siteId}/dashboard`)} disabled={busy}>
          {dirty ? 'Cancel' : 'Back'}
        </Button>
        <Button
          variant="primary"
          size="lg"
          className="flex-1"
          onClick={saveChanges}
          disabled={busy || processing || !name.trim() || !dirty}
        >
          {busy ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
      {viewingPhoto?.image && <PhotoViewer blob={viewingPhoto.image} title={`Photo of ${observation.name}`} onClose={() => setViewingPhotoId(null)} />}
    </Page>
  )
}
