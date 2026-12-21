// @vitest-environment jsdom
import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WHALE_ARTWORK, type WhaleArtwork } from '../src/client/home-whale/artwork.ts'
import { attachPixelWhale } from '../src/client/home-whale/renderer.ts'

const releases: (() => void)[] = []
afterEach(() => {
  for (const release of releases.splice(0)) release()
  cleanup()
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function scene(options: WhaleArtwork = WHALE_ARTWORK, missingContext = -1) {
  let now = 0
  let nextFrame = 1
  const frames = new Map<number, FrameRequestCallback>()
  const drawing = () => ({
    clearRect: vi.fn(), drawImage: vi.fn(), setTransform: vi.fn(),
    globalAlpha: 1,
  })
  const contexts: ReturnType<typeof drawing>[] = []
  const canvases: HTMLCanvasElement[] = []
  const image = document.createElement('img')
  Object.defineProperties(image, { naturalWidth: { value: 180, configurable: true }, naturalHeight: { value: 180 } })
  vi.stubGlobal('Image', function () { return image })
  const media = Object.assign(new EventTarget(), { matches: false })
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const disposers: ReturnType<typeof vi.fn>[] = []
  let onResize = () => {}
  let onVisibility: (entries: { isIntersecting: boolean }[]) => void = () => {}
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    const context = drawing()
    const partial: Partial<CanvasRenderingContext2D> = context
    contexts.push(context)
    canvases.push(this)
    return contexts.length - 1 === missingContext ? null : partial as CanvasRenderingContext2D
  })
  vi.stubGlobal('devicePixelRatio', 3)
  vi.stubGlobal('matchMedia', () => media)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = nextFrame++
    frames.set(id, callback)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id) })
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { onResize = callback; disposers.push(this.disconnect) }
    observe() {}
    disconnect = vi.fn()
  })
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof onVisibility) { onVisibility = callback; disposers.push(this.disconnect) }
    observe() {}
    disconnect = vi.fn()
  })
  const surface = document.createElement('div')
  const canvas = document.createElement('canvas')
  let width = 1200
  Object.defineProperties(canvas, {
    clientWidth: { get: () => width }, clientHeight: { get: () => 900 },
  })
  vi.spyOn(canvas, 'getBoundingClientRect').mockImplementation(() => new DOMRect(10, 20, width, 900))
  surface.append(canvas)
  document.body.append(surface)
  const whale = attachPixelWhale(canvas, options, 'data:image/png;base64,fixture')
  const dispose = whale.dispose
  releases.push(dispose)
  const click = whale.play
  function step(time: number) {
    now = time
    const pending = [...frames.values()]
    frames.clear()
    for (const callback of pending) callback(time)
  }
  return {
    canvas, surface, contexts, canvases, image, media, hidden, disposers, frames,
    dispose, click, step, getContext,
    load: () => image.dispatchEvent(new Event('load')),
    redraw: whale.redraw,
    width: (value: number) => { width = value; onResize() },
    visibility: (entries: { isIntersecting: boolean }[]) => { onVisibility(entries) },
  }
}

describe('official home brand ripple', () => {
  it('loads once, fades the mark in place, and does not repeat automatically', () => {
    const s = scene()
    const output = s.contexts[0]!
    expect(s.image.hasAttribute('src')).toBe(false)
    expect(s.frames.size).toBe(0)
    s.click()
    expect(s.image.getAttribute('src')).toBe('data:image/png;base64,fixture')
    s.click()
    expect(s.frames.size).toBe(0)
    s.load()
    s.step(1500)
    expect(output.drawImage).toHaveBeenCalled()
    // Centered square: size = min(1200, 900) * 0.4 = 360, x = (1200-360)/2 = 420, y = 900*0.42 - 180 = 198.
    const draw = output.drawImage.mock.calls.at(-1)!
    expect(draw[1]).toBeCloseTo(420)
    expect(draw[2]).toBeCloseTo(198)
    expect(draw[3]).toBeCloseTo(360)
    expect(draw[4]).toBeCloseTo(360)
    expect(output.globalAlpha).toBe(1)
    const draws = output.drawImage.mock.calls.length
    s.step(6000)
    expect(s.frames.size).toBe(0)
    expect(output.drawImage).toHaveBeenCalledTimes(draws)
    s.click()
    s.step(6100)
    expect(output.drawImage.mock.calls.length).toBeGreaterThan(draws)
    s.dispose()
  })

  it('plays only when its handle requests it', () => {
    const s = scene()
    s.surface.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 200, clientY: 200 }))
    expect(s.image.hasAttribute('src')).toBe(false)
    s.click()
    expect(s.image.hasAttribute('src')).toBe(true)
  })

  it('keeps the mark centered in narrow homes', () => {
    const s = scene()
    s.width(390)
    s.step(16)
    s.click(); s.load(); s.step(1500)
    const draw = s.contexts[0]!.drawImage.mock.calls.at(-1)!
    // size = min(390, 900) * 0.4 = 156, x = (390-156)/2 = 117, y = 900*0.42 - 78 = 300.
    expect(draw[1]).toBeCloseTo(117)
    expect(draw[2]).toBeCloseTo(300)
    expect(draw[3]).toBeCloseTo(156)
    expect(s.canvas.width).toBe(780)
  })

  it('stops hidden work, expires elapsed animations, and clears when reduced motion is enabled', () => {
    const s = scene()
    s.click(); s.load(); s.step(100)
    s.hidden.mockReturnValue(true)
    s.step(200)
    expect(s.frames.size).toBe(0)
    s.hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(s.frames.size).toBe(1)
    s.visibility([])
    expect(s.frames.size).toBe(0)
    s.visibility([{ isIntersecting: true }])
    expect(s.frames.size).toBe(1)
    s.media.matches = true
    s.media.dispatchEvent(new Event('change'))
    expect(s.frames.size).toBe(0)
    s.click()
    s.media.matches = false
    s.media.dispatchEvent(new Event('change'))
    expect(s.frames.size).toBe(0)
    s.click()
    s.media.matches = true
    s.step(400)
    expect(s.frames.size).toBe(0)
    s.media.matches = false
    s.click()
    s.visibility([])
    s.step(10000)
    s.visibility([{ isIntersecting: true }])
    expect(s.frames.size).toBe(0)
  })

  it('does not start a late load after motion is disabled, but allows a subsequent explicit click', () => {
    const s = scene()
    s.click()
    s.media.matches = true
    s.load()
    expect(s.frames.size).toBe(0)
    s.media.matches = false
    s.click()
    expect(s.frames.size).toBe(1)
  })

  it('redraws for size changes without decoding the image again', () => {
    const s = scene()
    s.click(); s.load(); s.step(100)
    const draws = s.contexts[0]!.drawImage.mock.calls.length
    s.redraw()
    s.redraw()
    expect(s.contexts[0]!.drawImage.mock.calls.length).toBe(draws)
    s.step(150)
    expect(s.contexts[0]!.drawImage.mock.calls.length).toBeGreaterThan(draws)
    s.width(0)
    s.step(200)
    expect(s.frames.size).toBe(0)
    s.width(390)
    expect(s.canvas.width).not.toBe(780)
    s.step(250)
    expect(s.canvas.width).toBe(780)
    expect(s.contexts).toHaveLength(1)
  })

  it('cancels frames and rejects callbacks retained before disposal', () => {
    const s = scene()
    s.click()
    const lateLoad = s.image.onload!
    const lateError = s.image.onerror!
    s.dispose()
    lateLoad.call(s.image, new Event('load'))
    lateError.call(s.image, new Event('error'))
    s.redraw()
    s.visibility([{ isIntersecting: true }])
    s.click()
    expect(s.frames.size).toBe(0)
    expect(s.contexts).toHaveLength(1)
    expect(s.image.hasAttribute('src')).toBe(false)
    for (const disconnect of s.disposers) expect(disconnect).toHaveBeenCalledOnce()
  })

  it('leaves home usable without Canvas through an inert handle', () => {
    const s = scene(WHALE_ARTWORK, 0)
    s.click()
    s.redraw()
    s.dispose()
    expect(s.frames.size).toBe(0)
    expect(s.disposers).toHaveLength(0)
    expect(s.image.hasAttribute('src')).toBe(false)
  })

  it('contains decode failure and does not retry until remount', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const s = scene()
    s.click()
    s.image.dispatchEvent(new Event('error'))
    expect(warning).toHaveBeenCalledOnce()
    s.click(); s.step(100)
    expect(s.frames.size).toBe(0)
    expect(s.contexts[0]!.drawImage).not.toHaveBeenCalled()
  })
})
