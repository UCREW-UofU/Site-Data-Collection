import { downloadFile, isAndroid } from './download'

/** Web pages cannot write to the camera roll silently on iPhone; the share sheet's
 *  "Save Image" is the only route. Android can drop a file in Downloads with no prompt, and
 *  gallery apps show it. Computers have no camera roll, so nothing happens there. */
export type BackupMode = 'share' | 'download' | 'none'

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

export function backupMode(): BackupMode {
  if (typeof navigator === 'undefined') return 'none'
  if (isAndroid()) return 'download'
  if (isIOS() && typeof navigator.share === 'function') return 'share'
  return 'none'
}

/** Phones name every camera capture "image.jpg", so give each backup its own name. */
export function backupName(file: File, index = 0): string {
  const d = new Date(file.lastModified || Date.now())
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  const ext = /\.(\w{3,4})$/.exec(file.name)?.[1]?.toLowerCase() ?? 'jpg'
  return `UCREW_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${p(d.getMilliseconds(), 3)}_${index + 1}.${ext}`
}

export const downloadBackup = (file: File) => downloadFile(file, backupName(file))

/** Open the iPhone share sheet with these photos. Call straight from a tap. */
export async function shareBackup(files: File[]): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    await navigator.share({
      files: files.map((f, i) => new File([f], backupName(f, i), { type: f.type || 'image/jpeg' })),
    })
    return 'shared'
  } catch (err) {
    return (err as Error).name === 'AbortError' ? 'cancelled' : 'failed'
  }
}
