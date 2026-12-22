// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AddPhotoControls } from './AddPhotoControls'
import { ToastProvider } from './toast'

let root: Root
let container: HTMLDivElement
const getUserMedia = vi.fn()

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  getUserMedia.mockReturnValue(new Promise(() => undefined)) // camera never starts; we only check routing
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: vi.fn() })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim().includes(text))
const input = (id: string) => container.querySelector<HTMLInputElement>(`[data-testid=${id}]`)!

async function mount(onFile = vi.fn().mockResolvedValue(undefined), photoCount = 0) {
  await act(async () => root.render(createElement(ToastProvider, null, createElement(AddPhotoControls, { onFile, photoCount }))))
  return onFile
}

describe('AddPhotoControls', () => {
  it('Take photo opens the phone camera app, not the in-app camera', async () => {
    await mount()
    const clicked = vi.fn()
    input('native-camera-input').addEventListener('click', clicked)
    await act(async () => button('Take photo')!.click())
    expect(clicked).toHaveBeenCalledTimes(1)
    expect(getUserMedia).not.toHaveBeenCalled()
    expect(document.querySelector('dialog')).toBeNull()
  })

  it('the phone-camera input captures from the rear camera; the upload input has no capture so the camera roll opens', async () => {
    await mount()
    expect(input('native-camera-input').getAttribute('capture')).toBe('environment')
    expect(input('upload-input').hasAttribute('capture')).toBe(false)
    expect(input('upload-input').multiple).toBe(true)
  })

  it('Upload photo opens the picker', async () => {
    await mount()
    const clicked = vi.fn()
    input('upload-input').addEventListener('click', clicked)
    await act(async () => button('Upload photo')!.click())
    expect(clicked).toHaveBeenCalledTimes(1)
  })

  it('Multi-shot camera is still available as the secondary option', async () => {
    await mount()
    await act(async () => button('Multi-shot camera')!.click())
    expect(getUserMedia).toHaveBeenCalledTimes(1)
    expect(document.querySelector('dialog')).not.toBeNull()
  })

  it('photos from the phone camera app go through onFile', async () => {
    const onFile = await mount()
    const file = new File(['x'], 'IMG_1.jpg', { type: 'image/jpeg' })
    Object.defineProperty(input('native-camera-input'), 'files', { configurable: true, value: [file] })
    await act(async () => input('native-camera-input').dispatchEvent(new Event('change', { bubbles: true })))
    expect(onFile).toHaveBeenCalledWith(file, 'camera')
  })

  it('says "Take another" once the entry has a photo, and still opens the phone camera', async () => {
    await mount(undefined, 2)
    expect(button('Take photo')).toBeUndefined()
    const clicked = vi.fn()
    input('native-camera-input').addEventListener('click', clicked)
    await act(async () => button('Take another')!.click())
    expect(clicked).toHaveBeenCalledTimes(1)
  })
})
