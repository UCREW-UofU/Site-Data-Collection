/** How much photo data one phone should hold before exporting.
 *
 *  Browsers allow far more than this (roughly 60% of the phone's disk), so the browser's own
 *  quota is close to useless as a warning. What gives out first is memory: the export ZIP is
 *  built in memory, and older phones kill a tab that grows too large. This budget keeps one
 *  export comfortably buildable, at about 1 MB per photo. */
export const PHOTO_BUDGET_BYTES = 300 * 1024 * 1024
export const WARN_AT = 0.9

/** 0..1+. Whichever is closer to full: our photo budget or the browser's real quota. */
export function photoSpaceRatio(photoBytes: number, quotaRatio: number | null): number {
  return Math.max(photoBytes / PHOTO_BUDGET_BYTES, quotaRatio ?? 0)
}
