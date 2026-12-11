import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Button } from './kit'
import {
  IDENTITY, clampView, fitSize, panView, pinchView, toggleZoom, zoomAt,
  type Point, type Size, type View,
} from '../lib/zoom'

const DOUBLE_TAP_MS = 300
const TAP_SLOP_PX = 10

/** Native modal supplies Escape handling, focus trapping and focus restoration.
 *  The photo supports pinch-to-zoom, one-finger pan, double-tap and mouse wheel. */
export function PhotoViewer({ blob, title, onClose }: { blob: Blob; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState('')
  const [view, setView] = useState<View>(IDENTITY)
  const [box, setBox] = useState<Size>({ w: 0, h: 0 })
  const [natural, setNatural] = useState<Size>({ w: 0, h: 0 })

  const viewRef = useRef(view)
  viewRef.current = view
  const content = fitSize(box, natural)
  const geometry = useRef({ box, content })
  geometry.current = { box, content }

  const apply = useCallback((next: View) => {
    viewRef.current = next
    setView(next)
  }, [])

  useEffect(() => {
    const objectUrl = URL.createObjectURL(blob)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [blob])
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      element?.close()
      document.body.style.overflow = overflow
    }
  }, [])

  // Track the stage size (rotation, address-bar changes) and re-clamp.
  useLayoutEffect(() => {
    const element = stage.current
    if (!element) return
    const measure = () => setBox({ w: element.clientWidth, h: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    apply(clampView(viewRef.current, box, fitSize(box, natural)))
  }, [box, natural, apply])

  // Gesture state lives in refs: pointer events fire far faster than renders.
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<{
    start: View
    origin: Point[]
    moved: boolean
  } | null>(null)
  const lastTap = useRef<{ time: number; point: Point } | null>(null)

  /** Pointer position relative to the stage centre, matching the zoom math. */
  const local = (event: { clientX: number; clientY: number }): Point => {
    const rect = stage.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 }
  }
  const beginGesture = () => {
    gesture.current = { start: viewRef.current, origin: [...pointers.current.values()], moved: false }
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    stage.current?.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, local(event))
    beginGesture()
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return
    pointers.current.set(event.pointerId, local(event))
    const { box: b, content: c } = geometry.current
    const now = [...pointers.current.values()]
    const g = gesture.current
    if (now.length >= 2 && g.origin.length >= 2) {
      g.moved = true
      apply(pinchView(g.start, [g.origin[0], g.origin[1]], [now[0], now[1]], b, c))
    } else if (now.length === 1 && g.origin.length === 1) {
      const dx = now[0].x - g.origin[0].x
      const dy = now[0].y - g.origin[0].y
      if (Math.hypot(dx, dy) > TAP_SLOP_PX) g.moved = true
      if (g.moved) apply(panView(g.start, dx, dy, b, c))
    }
  }
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = pointers.current.get(event.pointerId)
    const wasTap = event.type === 'pointerup' && pointers.current.size === 1 && gesture.current && !gesture.current.moved
    pointers.current.delete(event.pointerId)
    if (wasTap && point) {
      const now = Date.now()
      const previous = lastTap.current
      if (previous && now - previous.time < DOUBLE_TAP_MS && Math.hypot(point.x - previous.point.x, point.y - previous.point.y) < 40) {
        lastTap.current = null
        apply(toggleZoom(viewRef.current, point, geometry.current.box, geometry.current.content))
      } else {
        lastTap.current = { time: now, point }
      }
    }
    // Fingers left over become the new baseline so a lifted finger doesn't jump the photo.
    if (pointers.current.size > 0) beginGesture()
    else gesture.current = null
  }

  // Wheel zoom needs a non-passive listener to prevent page scroll.
  useEffect(() => {
    const element = stage.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const at = { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 }
      const { box: b, content: c } = geometry.current
      apply(zoomAt(viewRef.current, Math.exp(-event.deltaY * 0.0015), at, b, c))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [apply])

  const zoomed = view.scale > 1.05
  return (
    <dialog ref={dialog} aria-label={title} onCancel={onClose} className="m-auto h-[95dvh] max-h-none w-[96vw] max-w-none rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] backdrop:bg-black/80">
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] p-3">
          <h2 className="min-w-0 truncate font-semibold">{title}</h2>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="secondary"
              onClick={() => apply(zoomed ? IDENTITY : zoomAt(viewRef.current, 2.5, { x: 0, y: 0 }, box, content))}
            >{zoomed ? 'Fit photo' : 'Zoom in'}</Button>
            <Button variant="ghost" onClick={onClose}>Close photo</Button>
          </div>
        </div>
        <div
          ref={stage}
          data-testid="photo-stage"
          className="relative min-h-0 flex-1 touch-none select-none overflow-hidden bg-black/5"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        >
          {url && (
            <img
              src={url}
              alt={title}
              draggable={false}
              onLoad={(event) => setNatural({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
              data-scale={view.scale.toFixed(3)}
              className="absolute inset-0 m-auto max-h-full max-w-full origin-center select-none will-change-transform"
              style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
            />
          )}
        </div>
        <p className="shrink-0 border-t border-[var(--border)] px-3 py-1.5 text-center text-xs text-[var(--text-3)]">Pinch or double-tap to zoom · drag to move</p>
      </div>
    </dialog>
  )
}
