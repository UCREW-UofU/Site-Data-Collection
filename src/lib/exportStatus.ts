import type { Observation, Site } from '@/db/types'

export type ExportState = 'empty' | 'never' | 'changed' | 'exported'

export interface SiteExportInfo {
  state: ExportState
  observationCount: number
  lastExportedAt?: string
}

/** Per-site export status. "never" = has observations, never exported;
 *  "changed" = something was recorded or edited after the last export. */
export function computeExportStatus(
  sites: Pick<Site, 'id' | 'lastExportedAt'>[],
  observations: Pick<Observation, 'siteId' | 'createdAt' | 'updatedAt'>[],
): Map<string, SiteExportInfo> {
  const latest = new Map<string, { count: number; updatedAt: string }>()
  for (const o of observations) {
    const t = o.updatedAt || o.createdAt
    const cur = latest.get(o.siteId)
    latest.set(o.siteId, {
      count: (cur?.count ?? 0) + 1,
      updatedAt: cur && cur.updatedAt > t ? cur.updatedAt : t,
    })
  }
  const out = new Map<string, SiteExportInfo>()
  for (const s of sites) {
    const l = latest.get(s.id)
    const count = l?.count ?? 0
    const state: ExportState =
      count === 0
        ? 'empty'
        : !s.lastExportedAt
          ? 'never'
          : l!.updatedAt > s.lastExportedAt
            ? 'changed'
            : 'exported'
    out.set(s.id, { state, observationCount: count, lastExportedAt: s.lastExportedAt })
  }
  return out
}

export const EXPORT_STATE_LABEL: Record<ExportState, string> = {
  empty: 'No observations yet',
  never: 'Not exported yet',
  changed: 'Changes since last export',
  exported: 'Exported',
}

export const needsExport = (state: ExportState | undefined) =>
  state === 'never' || state === 'changed'
