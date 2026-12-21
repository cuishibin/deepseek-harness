/**
 * Render the Web application’s browser favicon and install icons from the
 * custom square artwork.
 *
 * The source is a 180×180 PNG with a rounded transparent background and an
 * opaque blue mark. The favicon and generic install icons keep that rounded
 * transparency. The Apple touch icon and the maskable PWA icon flatten the
 * artwork onto white so system masks never expose transparent pixels; the
 * mask’s safe circle keeps the opaque mark whole.
 *
 * The committed PNGs under `public/` are the output; rerun
 * `pnpm --filter @deepseek-ai/dsh-web-frontend run render:app-icons` after the
 * artwork changes.
 * @module render-app-icons
 */

import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Source PNG owned by the Web application; square with transparent rounded corners. */
export const ARTWORK_SOURCE = fileURLToPath(new URL('../assets/lt.png', import.meta.url))

/** Directory the generated PNGs are committed to. */
export const ICON_OUTPUT_DIRECTORY = fileURLToPath(new URL('../public/', import.meta.url))

/** Browser favicon file served from `public/`. */
export const FAVICON_FILE = 'favicon.png'

/** Square edge of the browser favicon. */
export const FAVICON_SIZE = 180

/** Radius a platform mask is guaranteed to show, as a fraction of the icon edge. */
export const MASKABLE_SAFE_RADIUS_RATIO = 0.4

/** One committed install icon: the manifest or link member it serves and its edge in pixels. */
export interface AppIconVariant {
  /** File name inside `public/`. */
  readonly file: string
  /** Square edge in pixels. */
  readonly size: number
  /** Target rendering; `tile` and `maskable` flatten onto opaque white. */
  readonly kind: 'rounded' | 'tile' | 'maskable'
}

/**
 * Install icons the Web application ships. Chrome requires the 192px and 512px
 * raster pair to offer installation. Platforms that apply their own masks
 * receive a separate opaque maskable icon; Safari prefers the linked Apple touch icon.
 */
export const APP_ICON_VARIANTS: readonly AppIconVariant[] = [
  { file: 'icon-192.png', size: 192, kind: 'rounded' },
  { file: 'icon-512.png', size: 512, kind: 'rounded' },
  { file: 'icon-maskable-512.png', size: 512, kind: 'maskable' },
  { file: 'apple-touch-icon.png', size: 180, kind: 'tile' },
]

/**
 * Reject artwork that cannot render every icon variant.
 * @param source - complete source image bytes.
 * @throws when the source is not a square PNG.
 */
async function assertArtwork(source: Buffer): Promise<void> {
  const { default: sharp } = await import('sharp')
  const metadata = await sharp(source).metadata().catch((error: unknown) => {
    throw new Error(`web icons: artwork source must be a PNG: ${String(error)}`)
  })
  if (metadata.format !== 'png' || metadata.width === undefined || metadata.height === undefined) {
    throw new Error('web icons: artwork source must be a PNG')
  }
  if (metadata.width !== metadata.height) throw new Error('web icons: artwork source must be square')
}

/**
 * Rasterize the artwork at a square edge.
 * @param source - complete source image bytes.
 * @param size - square edge in pixels.
 * @param opaque - whether to flatten transparency onto white.
 * @returns the PNG bytes.
 */
async function renderPng(source: Buffer, size: number, opaque: boolean): Promise<Buffer> {
  const { default: sharp } = await import('sharp')
  let pipeline = sharp(source).resize(size, size, { kernel: 'lanczos3' })
  if (opaque) pipeline = pipeline.flatten({ background: '#ffffff' })
  return pipeline.png().toBuffer()
}

/**
 * Render the browser favicon from the artwork.
 * @param source - complete source image bytes.
 * @returns the favicon PNG bytes.
 */
export async function renderFavicon(source: Buffer): Promise<Buffer> {
  await assertArtwork(source)
  return renderPng(source, FAVICON_SIZE, false)
}

/**
 * Render every install icon from the artwork.
 * @param source - complete source image bytes.
 * @returns one PNG per {@link APP_ICON_VARIANTS} entry, in declaration order.
 */
export async function renderAppIcons(source: Buffer): Promise<readonly { variant: AppIconVariant; png: Buffer }[]> {
  await assertArtwork(source)
  return Promise.all(APP_ICON_VARIANTS.map(async variant => ({
    variant,
    png: await renderPng(source, variant.size, variant.kind !== 'rounded'),
  })))
}

async function main(): Promise<void> {
  const source = await readFile(ARTWORK_SOURCE)
  const favicon = await renderFavicon(source)
  const icons = await renderAppIcons(source)
  await writeFile(resolve(ICON_OUTPUT_DIRECTORY, FAVICON_FILE), favicon)
  await Promise.all(icons.map(async ({ variant, png }) => {
    await writeFile(resolve(ICON_OUTPUT_DIRECTORY, variant.file), png)
  }))
  console.info(`web icons: wrote ${FAVICON_FILE}, ${icons.map(icon => icon.variant.file).join(', ')} to ${ICON_OUTPUT_DIRECTORY}`)
}

if (process.argv[1] !== undefined && import.meta.filename === resolve(process.argv[1])) await main()
