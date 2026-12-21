import type { IconProps } from './icons/props.ts'
import ltUrl from './assets/lt.png'

/**
 * Render the brand mark.
 * @param props.size - width and height in px (default 24; the artwork is square).
 * @param props.className - extra class for layout placement.
 * @returns the mark image (aria-hidden; pair with the wordmark for accessibility).
 */
export function FishLogo({ size = 24, className }: IconProps) {
  return <img src={ltUrl} width={size} height={size} className={className} alt="" aria-hidden="true" draggable={false} />
}
