/** The brand-mark ripple: one bundled static image faded in place by clicks. */
import type { WhaleArtwork } from './artwork.ts'

/** Control of one attached home decoration. */
export interface PixelWhaleHandle {
  /** Request one playback; ignored while playing, failed, hidden, or under reduced motion. */
  play: () => void
  /**
   * Repaint at the next frame, coalescing calls and ignored after disposal.
   * The owner calls it when layout changes; size changes are observed here.
   */
  redraw: () => void
  /** Release frame work, image pixels, and observers; late image loads are ignored. */
  dispose: () => void
}

const NO_WHALE: PixelWhaleHandle = { play: () => {}, redraw: () => {}, dispose: () => {} }

/**
 * Bind one noninteractive, initially transparent home decoration.
 * Missing Canvas support returns a no-op handle, so home stays usable without decoration.
 * An image failure stops decoration and logs a reload action.
 * @param canvas - presentation-owned output.
 * @param options - fixed opacity and duration artwork.
 * @param imageUrl - URL of the packaged brand image, loaded once on the first eligible playback.
 * @returns the playback trigger and its teardown.
 */
export function attachPixelWhale(canvas: HTMLCanvasElement, options: WhaleArtwork, imageUrl: string): PixelWhaleHandle {
  const context = canvas.getContext('2d')
  if (context === null) return NO_WHALE
  const ctx = context
  const image = new Image()
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  let loaded = false
  let loading = false
  let disposed = false
  let failed = false
  let visible = true
  let frame = 0
  let layoutFrame = 0
  let started: number | undefined
  let width = 0
  let height = 0

  const moving = () => !media.matches
  const drawable = () => !disposed && !document.hidden && visible && width > 0 && height > 0

  function clear(): void {
    ctx.clearRect(0, 0, width, height)
  }

  function stop(): void {
    cancelAnimationFrame(frame)
    frame = 0
    started = undefined
    clear()
  }

  function fail(error: unknown): void {
    if (disposed) return
    failed = true
    stop()
    console.warn('Home brand decoration is unavailable; home remains usable. Reload the page to retry.', error)
  }

  function paint(now: number): void {
    clear()
    if (started === undefined) return
    const progress = (now - started) / options.rippleDurationMs
    if (progress >= 1) {
      started = undefined
      return
    }
    const fade = Math.min(1, progress * 15, (1 - progress) * 10)
    const size = Math.min(width, height) * 0.4
    ctx.globalAlpha = options.activeOpacity * fade
    ctx.drawImage(image, (width - size) / 2, height * 0.42 - size / 2, size, size)
    ctx.globalAlpha = 1
  }

  function tick(now: number): void {
    frame = 0
    if (!drawable()) return
    if (!moving()) { stop(); return }
    paint(now)
    if (started !== undefined) frame = requestAnimationFrame(tick)
  }

  function resume(): void {
    cancelAnimationFrame(frame)
    frame = 0
    if (disposed) return
    if (!moving()) { stop(); return }
    if (!drawable()) return
    paint(performance.now())
    if (started !== undefined) frame = requestAnimationFrame(tick)
  }

  function resize(): void {
    width = canvas.clientWidth
    height = canvas.clientHeight
    const dpr = Math.min(devicePixelRatio, 2)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    resume()
  }

  // Layout redraws the image, so bursts of size changes collapse into one frame.
  function scheduleResize(): void {
    if (disposed || layoutFrame !== 0) return
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = 0
      resize()
    })
  }

  function begin(): void {
    if (!moving() || !drawable()) return
    started = performance.now()
    resume()
  }

  image.onload = () => {
    if (disposed) return
    loaded = true
    begin()
  }
  image.onerror = () => { fail(new Error('Home brand image could not be decoded')) }

  function play(): void {
    if (failed || !moving() || !drawable() || started !== undefined) return
    if (loaded) { begin(); return }
    if (loading) return
    loading = true
    image.src = imageUrl
  }

  const sizeObserver = new ResizeObserver(scheduleResize)
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false
    resume()
  })
  sizeObserver.observe(canvas)
  visibilityObserver.observe(canvas)
  document.addEventListener('visibilitychange', resume)
  media.addEventListener('change', resume)
  resize()
  const dispose = (): void => {
    disposed = true
    stop()
    cancelAnimationFrame(layoutFrame)
    layoutFrame = 0
    image.onload = image.onerror = null
    image.removeAttribute('src')
    loaded = false
    sizeObserver.disconnect()
    visibilityObserver.disconnect()
    document.removeEventListener('visibilitychange', resume)
    media.removeEventListener('change', resume)
  }
  return { play, redraw: scheduleResize, dispose }
}
