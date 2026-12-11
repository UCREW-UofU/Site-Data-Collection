import { describe, expect, it } from 'vitest'
import { IDENTITY, MAX_SCALE, clampView, fitSize, panView, pinchView, toggleZoom, zoomAt } from './zoom'

const box = { w: 400, h: 600 }
const content = { w: 400, h: 300 } // a landscape photo fitted into the box

describe('fitSize', () => {
  it('fits a wide photo to the box width and a tall one to the height', () => {
    expect(fitSize(box, { w: 4000, h: 3000 })).toEqual({ w: 400, h: 300 })
    expect(fitSize(box, { w: 1000, h: 4000 })).toEqual({ w: 150, h: 600 })
  })
})

describe('clampView', () => {
  it('snaps to identity at scale 1 and limits scale', () => {
    expect(clampView({ scale: 0.5, x: 40, y: 9 }, box, content)).toEqual(IDENTITY)
    expect(clampView({ scale: 99, x: 0, y: 0 }, box, content).scale).toBe(MAX_SCALE)
  })

  it('does not let the image be dragged past its edges', () => {
    const v = clampView({ scale: 2, x: 9999, y: 9999 }, box, content)
    expect(v.x).toBe(200) // (400*2 - 400) / 2
    expect(v.y).toBe(0) // 300*2 = 600 fits the 600 box height, so no vertical pan
  })
})

describe('pinchView', () => {
  const p = (x: number, y: number) => ({ x, y })

  it('doubles the scale when the fingers spread to twice the distance', () => {
    const v = pinchView(IDENTITY, [p(-50, 0), p(50, 0)], [p(-100, 0), p(100, 0)], box, content)
    expect(v.scale).toBeCloseTo(2)
    expect(v.x).toBeCloseTo(0)
  })

  it('zooms back out when the fingers pinch together, never below 1', () => {
    const zoomedIn = { scale: 3, x: 0, y: 0 }
    const v = pinchView(zoomedIn, [p(-100, 0), p(100, 0)], [p(-10, 0), p(10, 0)], box, content)
    expect(v).toEqual(IDENTITY)
  })

  it('follows the fingers when both move together', () => {
    const start = { scale: 2, x: 0, y: 0 }
    const v = pinchView(start, [p(-50, 0), p(50, 0)], [p(-30, 0), p(70, 0)], box, content)
    expect(v.scale).toBeCloseTo(2)
    expect(v.x).toBeCloseTo(20)
  })

  it('ignores a gesture that starts with fingers on the same spot', () => {
    expect(pinchView(IDENTITY, [p(0, 0), p(0, 0)], [p(-50, 0), p(50, 0)], box, content)).toEqual(IDENTITY)
  })
})

describe('zoomAt / panView / toggleZoom', () => {
  it('keeps the tapped point fixed when zooming', () => {
    const at = { x: 100, y: 0 }
    const v = zoomAt(IDENTITY, 2, at, box, content)
    expect(v.scale).toBe(2)
    expect(v.x).toBe(-100) // content that was at +100 is still at +100 on screen
  })

  it('pans a zoomed photo but not one at fit size', () => {
    expect(panView({ scale: 2, x: 0, y: 0 }, -80, 0, box, content).x).toBe(-80)
    expect(panView(IDENTITY, -80, 30, box, content)).toEqual(IDENTITY)
  })

  it('double-tap zooms in, then back out', () => {
    const zoomed = toggleZoom(IDENTITY, { x: 0, y: 0 }, box, content)
    expect(zoomed.scale).toBe(2.5)
    expect(toggleZoom(zoomed, { x: 0, y: 0 }, box, content)).toEqual(IDENTITY)
  })
})
