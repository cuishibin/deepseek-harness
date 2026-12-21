/** Generated Web icon dimensions and the artwork generator’s source validation. */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import {
  APP_ICON_VARIANTS, ARTWORK_SOURCE, FAVICON_SIZE, ICON_OUTPUT_DIRECTORY, renderAppIcons, renderFavicon,
} from '../scripts/render-app-icons.ts'
import { pngSize } from './png-size.ts'

describe('web icons', () => {
  it('ships every declared install variant at its declared edge', async () => {
    for (const variant of APP_ICON_VARIANTS) {
      expect(pngSize(await readFile(join(ICON_OUTPUT_DIRECTORY, variant.file))))
        .toEqual([variant.size, variant.size])
    }
  })

  it('renders the favicon from the square custom artwork', async () => {
    const source = await readFile(ARTWORK_SOURCE)
    const favicon = await renderFavicon(source)
    expect(pngSize(favicon)).toEqual([FAVICON_SIZE, FAVICON_SIZE])
    expect(pngSize(source)).toEqual([FAVICON_SIZE, FAVICON_SIZE])
  })

  it('rejects non-PNG artwork', async () => {
    await expect(renderFavicon(Buffer.from('<svg/>'))).rejects.toThrow(/must be a PNG/)
    await expect(renderAppIcons(Buffer.from('<svg/>'))).rejects.toThrow(/must be a PNG/)
  })

  it('rejects non-square artwork', async () => {
    const rectangular = await sharp({ create: { width: 2, height: 1, channels: 4, background: '#00000000' } })
      .png()
      .toBuffer()
    await expect(renderFavicon(rectangular)).rejects.toThrow(/must be square/)
    await expect(renderAppIcons(rectangular)).rejects.toThrow(/must be square/)
  })
})
