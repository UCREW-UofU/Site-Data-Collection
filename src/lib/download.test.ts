// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { canShareZip, shareFile } from './download'

const blob = new Blob(['x'], { type: 'application/zip' })
const setNav = (props: Record<string, unknown>) => {
  for (const [k, v] of Object.entries(props)) {
    Object.defineProperty(navigator, k, { value: v, configurable: true })
  }
}
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36'

afterEach(() => {
  setNav({ share: undefined, canShare: undefined, userAgent: 'jsdom' })
})

describe('canShareZip', () => {
  it('is true on iOS when the browser can share files', () => {
    setNav({ userAgent: IOS, share: vi.fn(), canShare: () => true })
    expect(canShareZip(blob, 'a.zip')).toBe(true)
  })
  it('is false on Android even if canShare() claims true (share() rejects zip there)', () => {
    setNav({ userAgent: ANDROID, share: vi.fn(), canShare: () => true })
    expect(canShareZip(blob, 'a.zip')).toBe(false)
  })
  it('is false when the Web Share API is missing', () => {
    setNav({ userAgent: IOS, share: undefined, canShare: undefined })
    expect(canShareZip(blob, 'a.zip')).toBe(false)
  })
})

describe('shareFile', () => {
  it('returns shared / cancelled / failed', async () => {
    setNav({ share: vi.fn().mockResolvedValue(undefined) })
    expect(await shareFile(blob, 'a.zip')).toBe('shared')
    setNav({ share: vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' })) })
    expect(await shareFile(blob, 'a.zip')).toBe('cancelled')
    setNav({ share: vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'NotAllowedError' })) })
    expect(await shareFile(blob, 'a.zip')).toBe('failed')
  })
})
