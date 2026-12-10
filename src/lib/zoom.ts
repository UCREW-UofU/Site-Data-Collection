/** Pure pinch/pan/zoom math for the photo viewer. All points are relative to the
 *  centre of the viewing box, and the image is scaled around that centre. */

export interface View {
  scale: number
  x: number
  y: number
}
export interface Size {
  w: number
  h: number
}
export interface Point {
  x: number
  y: number
}

export const MIN_SCALE = 1
export const MAX_SCALE = 6
export const IDENTITY: View = { scale: 1, x: 0, y: 0 }

/** Size of an image fitted ("contain") inside a box at scale 1. */
export function fitSize(box: Size, natural: Size): Size {
  if (!natural.w || !natural.h || !box.w || !box.h) return box
  const ratio = Math.min(box.w / natural.w, box.h / natural.h)
  return { w: natural.w * ratio, h: natural.h * ratio }
}

/** Keep the scale in range and the image from being dragged off-screen. */
export function clampView(v: View, box: Size, content: Size): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale))
  if (scale === MIN_SCALE) return IDENTITY
  const maxX = Math.max(0, (content.w * scale - box.w) / 2)
  const maxY = Math.max(0, (content.h * scale - box.h) / 2)
  return {
    scale,
    x: Math.min(maxX, Math.max(-maxX, v.x)),
    y: Math.min(maxY, Math.max(-maxY, v.y)),
  }
}

const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Scale by `factor` keeping the content under `at` fixed on screen. */
export function zoomAt(v: View, factor: number, at: Point, box: Size, content: Size): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor))
  const k = scale / v.scale
  return clampView({ scale, x: at.x - (at.x - v.x) * k, y: at.y - (at.y - v.y) * k }, box, content)
}

/** Two-finger gesture: scale by the change in finger spread, and follow the
 *  midpoint so the pinched spot stays under the fingers. */
export function pinchView(
  start: View,
  from: [Point, Point],
  to: [Point, Point],
  box: Size,
  content: Size,
): View {
  const d0 = dist(from[0], from[1])
  if (d0 < 1) return start
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, start.scale * (dist(to[0], to[1]) / d0)))
  const m0 = mid(from[0], from[1])
  const m1 = mid(to[0], to[1])
  const k = scale / start.scale
  return clampView(
    { scale, x: m1.x - (m0.x - start.x) * k, y: m1.y - (m0.y - start.y) * k },
    box,
    content,
  )
}

/** One-finger drag while zoomed in. */
export function panView(start: View, dx: number, dy: number, box: Size, content: Size): View {
  return clampView({ scale: start.scale, x: start.x + dx, y: start.y + dy }, box, content)
}

/** Double-tap: zoom in around the tap, or back out if already zoomed. */
export function toggleZoom(v: View, at: Point, box: Size, content: Size, target = 2.5): View {
  return v.scale > 1.05 ? IDENTITY : zoomAt(v, target, at, box, content)
}
