import { useRef, useState } from 'react'
import { Button } from './kit'
import { CameraIcon, ImageIcon } from './icons'
import { MultiPhotoCamera } from './MultiPhotoCamera'
import { useToast } from './toast'

/** Ways to add photos, best quality first:
 *  - Take photo: opens the phone's own camera app (full HDR / night / autofocus pipeline).
 *    One photo per launch.
 *  - Upload photo: pick one or many existing photos from the camera roll / files.
 *  - Multi-shot camera: our in-app live camera (several shots in a row, rear/selfie flip),
 *    which is lower quality because it records from the video stream.
 *  `onFile` is called once per photo, in order. 'camera' photos exist nowhere else on the phone;
 *  'upload' ones are already in its library. */
export type PhotoSource = 'camera' | 'upload'

export function AddPhotoControls({ onFile, onProcessingChange, successMessage, photoCount = 0, disabled = false, size = 'lg' }: {
  onFile: (file: File, source: PhotoSource) => Promise<void>
  onProcessingChange?: (processing: boolean) => void
  /** Toast shown after a batch is uploaded or shot with the phone camera app. */
  successMessage?: string
  /** Photos already on this entry; once there is one, the camera button reads "Take another". */
  photoCount?: number
  disabled?: boolean
  size?: 'md' | 'lg'
}) {
  const toast = useToast()
  const uploadRef = useRef<HTMLInputElement>(null)
  const nativeRef = useRef<HTMLInputElement>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [processing, setProcessing] = useState(false)

  const setBusy = (value: boolean) => {
    setProcessing(value)
    onProcessingChange?.(value)
  }

  const onFiles = async (files: FileList | null, input: HTMLInputElement | null, source: PhotoSource) => {
    if (!files?.length) return
    const picked = Array.from(files)
    // Reset so choosing the same photo again still fires onChange.
    if (input) input.value = ''
    setBusy(true)
    try {
      for (const file of picked) await onFile(file, source)
      if (successMessage) toast.show(successMessage)
    } catch (err) {
      console.error(err)
      toast.show('Could not add that photo', 'error')
    } finally {
      setBusy(false)
    }
  }

  const off = disabled || processing
  return (
    <>
      {/* No `capture` attribute: on phones this opens the photo library (with a camera option). */}
      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        aria-label="Upload photos from your device"
        data-testid="upload-input"
        onChange={(e) => void onFiles(e.target.files, e.target, 'upload')}
      />
      {/* `capture` launches the phone's own camera app. Default path for Take photo, and the
          fallback when the in-app camera can't start. */}
      <input
        ref={nativeRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-label="Take a photo with the phone camera app"
        data-testid="native-camera-input"
        onChange={(e) => void onFiles(e.target.files, e.target, 'camera')}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="primary" size={size} onClick={() => nativeRef.current?.click()} disabled={off}>
          <CameraIcon width={20} height={20} /> {photoCount > 0 ? 'Take another' : 'Take photo'}
        </Button>
        <Button variant="secondary" size={size} onClick={() => uploadRef.current?.click()} disabled={off}>
          <ImageIcon width={20} height={20} /> Upload photo
        </Button>
      </div>
      <Button variant="ghost" size="md" onClick={() => setCameraOpen(true)} disabled={off} className="-mt-1 self-center">
        Multi-shot camera (lower quality)
      </Button>
      <p className="text-center text-xs text-[var(--text-3)]">
        The camera takes one photo per tap and every photo is added to this entry. For several at once, shoot them in your Camera app, then tap Upload photo and select them all.
      </p>
      {processing && <p role="status" className="-mt-1 text-center text-sm text-[var(--text-2)]">Processing photos…</p>}
      {cameraOpen && (
        <MultiPhotoCamera
          onPhoto={(file) => onFile(file, 'camera')}
          onDone={() => setCameraOpen(false)}
          onFallback={() => { setCameraOpen(false); nativeRef.current?.click() }}
        />
      )}
    </>
  )
}
