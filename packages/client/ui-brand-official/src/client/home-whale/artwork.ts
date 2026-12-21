/** Fixed artwork choices for the official home decoration. */

/** Visual parameters of the brand-mark ripple. */
export interface WhaleArtwork {
  /** Maximum fill opacity over the playback envelope. */
  activeOpacity: number
  /** One click's total lifetime in milliseconds. */
  rippleDurationMs: number
}

/** The official artwork; these values are part of the design, not deployment settings. */
export const WHALE_ARTWORK: WhaleArtwork = {
  activeOpacity: 0.55,
  rippleDurationMs: 5700,
}
