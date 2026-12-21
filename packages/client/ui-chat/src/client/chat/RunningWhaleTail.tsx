/** Static brand mark for the running Chat status. */
import ltUrl from '../assets/lt.png'
import css from './ChatView.module.css'

/** Render the decorative running icon.
 * @returns the brand artwork image.
 */
export function RunningWhaleTail() {
  return (
    <span className={css.runningIcon} aria-hidden="true">
      <img className={css.runningBrand} src={ltUrl} alt="" draggable={false} />
    </span>
  )
}
