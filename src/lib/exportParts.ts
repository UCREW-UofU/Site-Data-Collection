import type { ExportRecord, Observation, Site } from '@/db/types'

/** Exports are numbered per site. The number only moves on once a part's photos have been
 *  cleared from the phone: until then a re-export contains everything the last one did, so it
 *  reuses the number (and file name) and the lead's merge swaps it in. */
export function nextPart(site: Pick<Site, 'exports'> | undefined): number {
  const cleared = (site?.exports ?? []).filter((e) => e.clearedAt).map((e) => e.part)
  return cleared.length ? Math.max(...cleared) + 1 : 1
}

/** The latest export whose photos are still on the phone, if any. */
export const openExport = (site: Pick<Site, 'exports'> | undefined): ExportRecord | undefined =>
  (site?.exports ?? []).find((e) => !e.clearedAt)

export const clearedExports = (site: Pick<Site, 'exports'> | undefined): ExportRecord[] =>
  (site?.exports ?? []).filter((e) => e.clearedAt).sort((a, b) => a.part - b.part)

/** Add an export record, replacing an earlier export of the same part. */
export function upsertExport(list: ExportRecord[] | undefined, rec: ExportRecord): ExportRecord[] {
  return [...(list ?? []).filter((e) => e.part !== rec.part), rec].sort((a, b) => a.part - b.part)
}

type PartManifest = {
  exportedAt: string
  device: { id: string; label: string; person: string }
  site: Site
  part?: number
  observations: Observation[]
}

/** Human-readable warnings for parts a student exported and cleared but the lead has not loaded. */
export function missingParts(manifests: PartManifest[]): string[] {
  const groups = new Map<string, PartManifest[]>()
  for (const m of manifests) {
    const key = `${m.device.id}|${m.site?.id ?? ''}`
    groups.set(key, [...(groups.get(key) ?? []), m])
  }
  const out: string[] = []
  for (const group of groups.values()) {
    const have = new Set(group.map((m) => m.part ?? 1))
    const latest = group.reduce((a, b) => (a.exportedAt >= b.exportedAt ? a : b))
    const who = latest.device.person || latest.device.label
    for (let part = 1; part < Math.max(...have); part++) {
      if (have.has(part)) continue
      const rec = latest.site?.exports?.find((e) => e.part === part)
      out.push(
        `${who}: part ${part} is missing${rec ? ` (“${rec.filename}”, ${rec.photoCount} photos)` : ''}. Those photos won't be in the merge.`,
      )
    }
  }
  return out
}
