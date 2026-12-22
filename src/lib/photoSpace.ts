/** Two limits, at about 1 MB per photo. Both are judgement calls, not measured ceilings.
 *
 *  - One assessment: its export ZIP is built in memory, and older phones kill a tab that grows
 *    too large.
 *  - Everything on the phone: past visits pile up. Browsers allow far more than this (roughly
 *    60% of the disk), so their own quota would warn too late. */
export const SITE_BUDGET_BYTES = 300 * 1024 * 1024
export const PHONE_BUDGET_BYTES = 1024 * 1024 * 1024
export const WARN_AT = 0.9

/** 0..1+. Whichever is closer to full: our phone budget or the browser's real quota. */
export function phoneRatio(totalBytes: number, quotaRatio: number | null): number {
  return Math.max(totalBytes / PHONE_BUDGET_BYTES, quotaRatio ?? 0)
}

/** Which warning to show, if any. A full phone comes first: exporting this site alone may not fix it. */
export function spaceWarning(siteBytes: number, phone: number): 'phone' | 'site' | null {
  if (phone >= WARN_AT) return 'phone'
  return siteBytes / SITE_BUDGET_BYTES >= WARN_AT ? 'site' : null
}
