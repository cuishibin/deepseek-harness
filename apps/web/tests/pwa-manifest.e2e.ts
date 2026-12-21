import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import sharp from 'sharp'
import {
  ARTWORK_SOURCE, FAVICON_FILE, FAVICON_SIZE, ICON_OUTPUT_DIRECTORY,
  MASKABLE_SAFE_RADIUS_RATIO, renderAppIcons, renderFavicon,
} from '../scripts/render-app-icons.ts'

const DIST_ROOT = fileURLToPath(new URL('../dist', import.meta.url))

/** Pixel facts needed to check generated icon geometry and artwork coverage. */
interface IconFacts {
  readonly width: number
  readonly height: number
  readonly corners: readonly number[]
  readonly logoRadius: number
  readonly logoPixels: number
}

/**
 * Inspect a generated PNG without a browser.
 * @param png - encoded image bytes.
 * @returns dimensions, corner opacity, and the opaque mark’s reach and area.
 */
async function iconFacts(png: Buffer): Promise<IconFacts> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const size = info.width
  let logoRadius = 0
  let logoPixels = 0
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const at = (y * size + x) * info.channels
      const alpha = data[at + 3]!
      const red = data[at]!
      const blue = data[at + 2]!
      if (alpha <= 250 || blue <= red + 40) continue
      logoPixels += 1
      logoRadius = Math.max(logoRadius, Math.hypot(x - (size - 1) / 2, y - (info.height - 1) / 2))
    }
  }
  const corners = [0, size - 1, (info.height - 1) * size, size * info.height - 1]
    .map(index => data[index * info.channels + 3]!)
  return { width: size, height: info.height, corners, logoRadius, logoPixels }
}

it('ships install metadata with the built web application', async () => {
  const index = await readFile(join(DIST_ROOT, 'index.html'), 'utf8')
  expect(index).toContain('<meta name="viewport" content="width=device-width, initial-scale=1" />')
  expect(index).toContain('<link rel="manifest" href="./manifest.webmanifest" />')
  expect(index).toContain('<link rel="apple-touch-icon" href="./apple-touch-icon.png" />')
  expect(index).toContain('<meta name="mobile-web-app-capable" content="yes" />')
  expect(index).toContain('<meta name="apple-mobile-web-app-title" content="DSH" />')
  // No `theme-color` here: `ThemePresenter` owns the single metadata node and
  // follows the resolved in-application theme, which a static media query
  // cannot. The manifest's `theme_color` covers the surrounding chrome before
  // the presenter runs, and `settings-chrome.e2e.ts` pins the live contract.

  const manifest: unknown = JSON.parse(await readFile(join(DIST_ROOT, 'manifest.webmanifest'), 'utf8'))
  // No `id`: a browser resolves an explicit `id` against the start URL's origin,
  // so only an absent `id`, which defaults to the resolved `start_url`, gives
  // each mount its own identity. `public-mount.e2e.ts` reads the resolved form.
  expect(manifest).toEqual({
    name: 'DeepSeek Harness',
    short_name: 'DSH',
    start_url: './',
    scope: './',
    // `standalone` keeps the phone's status bar; `fullscreen` hides it and the
    // navigation bar, which strands a chat surface with no clock or battery.
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  })
})

it('ships every generated install icon with its intended corner treatment', async () => {
  const source = await readFile(ARTWORK_SOURCE)
  const generated = await renderAppIcons(source)
  expect(generated.map(({ variant }) => [variant.file, `${variant.size}x${variant.size}`]))
    .toEqual([
      ['icon-192.png', '192x192'],
      ['icon-512.png', '512x512'],
      ['icon-maskable-512.png', '512x512'],
      ['apple-touch-icon.png', '180x180'],
    ])
  for (const { variant, png } of generated) {
    const shipped = await readFile(join(DIST_ROOT, variant.file))
    expect(shipped.equals(png), variant.file).toBe(true)
    const facts = await iconFacts(png)
    expect([facts.width, facts.height], variant.file).toEqual([variant.size, variant.size])
    expect(facts.logoPixels, variant.file).toBeGreaterThan(0)
    expect(facts.corners, variant.file)
      .toEqual(Array.from({ length: 4 }, () => variant.kind === 'rounded' ? 0 : 255))
  }
})

it('ships the custom PNG favicon with its rounded transparency', async () => {
  const index = await readFile(join(DIST_ROOT, 'index.html'), 'utf8')
  expect(index).toContain('<link rel="icon" type="image/png" href="./favicon.png" />')
  const source = await readFile(ARTWORK_SOURCE)
  const generated = await renderFavicon(source)
  const shipped = await readFile(join(DIST_ROOT, FAVICON_FILE))
  expect(shipped.equals(generated)).toBe(true)
  const facts = await iconFacts(shipped)
  expect([facts.width, facts.height]).toEqual([FAVICON_SIZE, FAVICON_SIZE])
  expect(facts.corners).toEqual([0, 0, 0, 0])
  expect(facts.logoPixels).toBeGreaterThan(0)
})

it('keeps the maskable mark inside the platform safe zone', async () => {
  const maskable = await readFile(join(DIST_ROOT, 'icon-maskable-512.png'))
  const facts = await iconFacts(maskable)
  expect(facts.corners).toEqual([255, 255, 255, 255])
  expect(facts.logoRadius).toBeLessThanOrEqual(MASKABLE_SAFE_RADIUS_RATIO * facts.width)
  expect(facts.logoPixels).toBeGreaterThan(0)
})

it('keeps the public and built favicon outputs identical', async () => {
  const source = await readFile(ARTWORK_SOURCE)
  const generated = await renderFavicon(source)
  const committed = await readFile(join(ICON_OUTPUT_DIRECTORY, FAVICON_FILE))
  const built = await readFile(join(DIST_ROOT, FAVICON_FILE))
  expect(committed.equals(generated)).toBe(true)
  expect(built.equals(generated)).toBe(true)
})
