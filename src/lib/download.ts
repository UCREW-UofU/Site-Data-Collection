/** Android Chromium reports canShare() as true for any file, then rejects a .zip
 *  (its share allow-list has no archives), so Android goes straight to a download. */
export const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)

export const asFile = (blob: Blob, filename: string) =>
  new File([blob], filename, { type: blob.type || 'application/zip' })

/** True when this device can open the native share sheet with the ZIP (iPhone/iPad). */
export function canShareZip(blob: Blob, filename: string): boolean {
  return (
    !isAndroid() &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [asFile(blob, filename)] })
  )
}

/** Open the share sheet. Must be called straight from a tap (share() needs a fresh user
 *  gesture), so build the blob first and share from a second tap.
 *  'failed' = the browser refused to share this file; use downloadFile instead. */
export async function shareFile(
  blob: Blob,
  filename: string,
): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    // Files only: on iOS a title/text next to the file is saved as a second .txt file.
    await navigator.share({ files: [asFile(blob, filename)] })
    return 'shared'
  } catch (err) {
    return (err as Error).name === 'AbortError' ? 'cancelled' : 'failed'
  }
}

export function downloadFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** One-step helper (used by the lead's merge): share sheet where it works, else download. */
export async function saveOrShare(
  blob: Blob,
  filename: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (canShareZip(blob, filename)) {
    const how = await shareFile(blob, filename)
    if (how !== 'failed') return how
  }
  downloadFile(blob, filename)
  return 'downloaded'
}
