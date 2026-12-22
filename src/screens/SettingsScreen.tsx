import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSettings } from '@/app/settings'
import { getStorageInfo, requestPersistentStorage, type StorageInfo } from '@/lib/storage'
import { Button, Card, TextField } from '@/ui/kit'
import { Page, TopBar } from '@/ui/nav'
import { PhotoSpaceMeter } from '@/ui/PhotoSpace'
import { useToast } from '@/ui/toast'

export function SettingsScreen() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const navigate = useNavigate()
  // `?? ''` guards devices whose settings row predates a field — belt and
  // suspenders alongside the backfill in db.ts's getSettings().
  const [name, setName] = useState(settings.personName ?? '')
  const [storage, setStorage] = useState<StorageInfo | null>(null)

  useEffect(() => {
    getStorageInfo().then(setStorage)
  }, [])

  const saveIdentity = async () => {
    await update({ personName: name.trim() })
    toast.show('Saved')
    navigate('/')
  }
  const identityDirty = name.trim() !== (settings.personName ?? '')

  return (
    <Page topBar={<TopBar title="Profile" back="/" logoTo="/" />}>
      <div className="flex flex-col gap-4">
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-semibold">You</h2>
          <p className="mb-3 text-xs text-[var(--text-3)]">
            Your name is stamped on every observation you record.
          </p>
          <div className="flex flex-col gap-2">
            <TextField
              label="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            placeholder="First and last name"
            />
            <Button variant="primary" onClick={saveIdentity} disabled={!identityDirty}>
              Save
            </Button>
          </div>
          <p className="mt-2 text-xs text-[var(--text-3)]">
            Device label: <span className="font-mono">{settings.deviceLabel}</span>
          </p>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold">Photos</h2>
          <label className="flex items-center justify-between gap-3 py-1.5 text-sm">
            <span>
              Also save photos to my phone
              <span className="block text-xs text-[var(--text-3)]">
                A backup outside this app. iPhone: tap Save Image when asked. Android: goes to
                Downloads automatically.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.backupPhotos}
              onChange={(e) => update({ backupPhotos: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-brand-500"
            />
          </label>
          <label className="flex items-center justify-between gap-3 py-1.5 text-sm">
            <span>
              Keep full-resolution originals
              <span className="block text-xs text-[var(--text-3)]">
                Off saves space. On uses much more — risky on iPhones.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.keepOriginals}
              onChange={(e) => update({ keepOriginals: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-brand-500"
            />
          </label>

          <div className="mt-3">
            <label className="text-sm">
              Working-copy size
              <select
                value={settings.imageMaxEdge}
                onChange={(e) => update({ imageMaxEdge: Number(e.target.value) })}
                className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm"
              >
                <option value={1800}>1800 px (smaller)</option>
                <option value={2400}>2400 px (recommended)</option>
                <option value={3200}>3200 px (sharper, bigger)</option>
              </select>
            </label>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 text-sm font-semibold">Photo space</h2>
          <PhotoSpaceMeter />
          <Link to="/storage" className="mt-2 inline-block text-sm font-medium underline">
            Free up space
          </Link>
          {storage?.supported ? (
            <>
              <p className="mt-2 text-xs text-[var(--text-3)]">
                Storage persistence:{' '}
                {storage.persisted ? (
                  <span className="text-green-600">granted</span>
                ) : (
                  <span className="text-amber-600">not granted</span>
                )}
                . Export at the end of each day so nothing is lost if the browser
                reclaims space.
              </p>
              {!storage.persisted && (
                <Button
                  variant="secondary"
                  className="mt-2"
                  onClick={async () => {
                    const ok = await requestPersistentStorage()
                    setStorage(await getStorageInfo())
                    toast.show(ok ? 'Persistence granted' : 'Browser declined — export often')
                  }}
                >
                  Request persistent storage
                </Button>
              )}
            </>
          ) : (
            <p className="text-xs text-[var(--text-3)]">
              This browser doesn't report storage usage.
            </p>
          )}
        </Card>

        <p className="px-1 text-center text-xs text-[var(--text-3)]">
          Site Collect · all data stays on this device until you export.
        </p>
      </div>
    </Page>
  )
}
