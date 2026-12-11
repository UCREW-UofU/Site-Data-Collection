import { useRef, useState } from 'react'
import { Button } from './kit'
import { CameraIcon, ImageIcon } from './icons'
import { MultiPhotoCamera } from './MultiPhotoCamera'
import { useToast } from './toast'

/** The two ways to add photos: shoot with the in-app camera (rear/front flip,
 *  several shots in a row) or upload existing ones from the camera roll / files.
 *  `onFile` is called once per photo, in order. */
export function AddPhotoControls({ onFile, onProcessingChange, successMessage, disabled = false, size = 'lg' }: {
  onFile: (file: File) => Promise<void>
  onProcessingChange?: (processing: boolean) => void
  /** Toast shown after a batch is uploaded or shot with the phone camera app. */
  successMessage?: string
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

  const onFiles = async (files: FileList | null, input: HTMLInputElement | null) => {
    if (!files?.length) return
    const picked = Array.from(files)
    // Reset so choosing the same photo again still fires onChange.
    if (input) input.value = ''
    setBusy(true)
    try {
      for (const file of picked) await onFile(file)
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
        onChange={(e) => void onFiles(e.target.files, e.target)}
      />
      {/* Fallback when the in-app camera can't start: hand off to the phone's camera app. */}
      <input
        ref={nativeRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-label="Take a photo with the phone camera app"
        data-testid="native-camera-input"
        onChange={(e) => void onFiles(e.target.files, e.target)}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="primary" size={size} onClick={() => setCameraOpen(true)} disabled={off}>
          <CameraIcon width={20} height={20} /> Take photo
        </Button>
        <Button variant="secondary" size={size} onClick={() => uploadRef.current?.click()} disabled={off}>
          <ImageIcon width={20} height={20} /> Upload photo
        </Button>
      </div>
      {processing && <p role="status" className="-mt-1 text-center text-sm text-[var(--text-2)]">Processing photos…</p>}
      {cameraOpen && (
        <MultiPhotoCamera
          onPhoto={onFile}
          onDone={() => setCameraOpen(false)}
          onFallback={() => { setCameraOpen(false); nativeRef.current?.click() }}
        />
      )}
    </>
  )
}
