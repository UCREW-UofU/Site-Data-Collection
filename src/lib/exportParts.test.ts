import { describe, expect, it } from 'vitest'
import type { ExportRecord, Observation, Site } from '@/db/types'
import type { BundlePhoto, ParsedBundle } from './bundle'
import { clearedExports, nextPart, openExport, upsertExport } from './exportParts'
import { exportZipName } from './filenames'
import { addBundles, mergeBundles } from './merge'
import { PHONE_BUDGET_BYTES, phoneRatio, SITE_BUDGET_BYTES, spaceWarning } from './photoSpace'

const rec = (part: number, clearedAt?: string): ExportRecord => ({
  part, filename: `p${part}.zip`, exportedAt: `2026-12-22T1${part}:00:00Z`, photoIds: [],
  photoCount: 5, observationCount: 1, bytes: 1, confirmed: true, clearedAt,
})
const ob = (id: string, name: string, note: string) =>
  ({ id, siteId: 's', systemId: 'y', systemName: 'Lighting', name, note, capturedBy: 'Ana', deviceId: 'd',
    createdAt: '', updatedAt: '' }) as Observation
const ph = (id: string, observationId: string, order: number) =>
  ({ id, observationId, siteId: 's', systemId: 'y', order, capturedAt: '', files: {} }) as unknown as BundlePhoto
const parsed = (part: number | undefined, at: string, observations: Observation[], photos: BundlePhoto[], exports?: ExportRecord[]) =>
  ({
    sourceName: `part${part}.zip`,
    blobs: new Map(photos.map((p) => [p.id, { image: new Blob(['x'], { type: 'image/jpeg' }), thumb: null, original: null }])),
    manifest: { part, exportedAt: at, device: { id: 'd', label: 'Phone', person: 'Ana' },
      site: { id: 's', code: 'S', name: 'S', exports } as Site, systems: [], observations, photos },
  }) as unknown as ParsedBundle

describe('export parts', () => {
  it('keeps the same part until its photos are cleared', () => {
    expect(nextPart({})).toBe(1)
    expect(nextPart({ exports: [rec(1)] })).toBe(1)
    expect(nextPart({ exports: [rec(1, 'x')] })).toBe(2)
    expect(nextPart({ exports: [rec(1, 'x'), rec(2)] })).toBe(2)
    expect(openExport({ exports: [rec(1, 'x'), rec(2)] })?.part).toBe(2)
    expect(clearedExports({ exports: [rec(1, 'x'), rec(2)] })).toHaveLength(1)
    expect(upsertExport([rec(1)], { ...rec(1), photoCount: 9 })).toEqual([{ ...rec(1), photoCount: 9 }])
  })
  it('gives later parts their own file name so they cannot overwrite part 1', () => {
    expect(exportZipName('Ana B', 'Site', 1)).toBe('Ana - Site.zip')
    expect(exportZipName('Ana B', 'Site', 2)).toBe('Ana - Site (part 2).zip')
  })
})

describe('merging parts', () => {
  const p1 = parsed(1, '2026-12-22T10:00:00Z', [ob('o1', 'Panel A', 'old')], [ph('a', 'o1', 0), ph('b', 'o1', 1)])
  const p2 = parsed(2, '2026-12-22T12:00:00Z', [ob('o1', 'Panel A1', 'new'), ob('o2', 'Panel B', '')], [ph('c', 'o1', 2)], [rec(1, 'x')])

  it('keeps both parts and every photo; edits after the clear win, notes are not repeated', () => {
    const { bundles, replaced } = addBundles([], [{ bundle: p1, fileName: '1' }, { bundle: p2, fileName: '2' }])
    expect(bundles).toHaveLength(2)
    expect(replaced).toEqual([])
    const r = mergeBundles([...bundles].reverse())
    expect(r.photos.map((p) => p.photo.id)).toEqual(['a', 'b', 'c'])
    expect(r.observations.map((o) => [o.name, o.note, o.photoCount])).toEqual([['Panel A1', 'new', 3], ['Panel B', '', 0]])
    expect(r.missing).toEqual([])
    expect(r.systemUsage[0]).toMatchObject({ observations: 2, photos: 3 })
  })
  it('warns the lead when an earlier part was not loaded', () => {
    expect(mergeBundles([p2]).missing[0]).toContain('part 1 is missing (“p1.zip”, 5 photos)')
  })
  it('a re-export of the same part still replaces the older one, and old bundles count as part 1', () => {
    const legacy = parsed(undefined, '2026-12-22T09:00:00Z', [], [])
    expect(addBundles([legacy], [{ bundle: p1, fileName: '1' }]).bundles).toEqual([p1])
  })
})

describe('space warnings', () => {
  it('uses whichever phone limit is closer', () => {
    expect(phoneRatio(PHONE_BUDGET_BYTES * 0.5, 0.02)).toBeCloseTo(0.5)
    expect(phoneRatio(0, 0.95)).toBe(0.95)
    expect(phoneRatio(0, null)).toBe(0)
  })
  it('warns about a full phone before a big assessment, and stays quiet otherwise', () => {
    expect(spaceWarning(SITE_BUDGET_BYTES, 0.95)).toBe('phone')
    expect(spaceWarning(SITE_BUDGET_BYTES * 0.9, 0.3)).toBe('site')
    expect(spaceWarning(SITE_BUDGET_BYTES * 0.5, 0.5)).toBeNull()
  })
})
