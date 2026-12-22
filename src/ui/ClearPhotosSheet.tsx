import { plural } from '@/lib/format'
import { Button } from './kit'
import { Sheet } from './Sheet'

/** The one confirmation before exported photos are removed from the phone. */
export function ClearPhotosSheet({ open, count, filename, onClose, onClear }: {
  open: boolean
  count: number
  filename?: string
  onClose: () => void
  onClear: () => void
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Is the ZIP safe?"
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>Not yet</Button>
          <Button variant="primary" className="flex-1" onClick={onClear}>
            Yes, clear {plural(count, 'photo')}
          </Button>
        </div>
      }
    >
      <p className="text-sm text-[var(--text-2)]">
        Open OneDrive (or Files, if you're offline) and check that{' '}
        <strong className="break-words">{filename}</strong> is there. After clearing, that ZIP
        has the only full-size copy from this app.
      </p>
    </Sheet>
  )
}
