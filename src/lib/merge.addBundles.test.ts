import { describe, expect, it } from 'vitest'
import type { ParsedBundle } from './bundle'
import { addBundles } from './merge'

const bundle = (device: string, site: string, exportedAt: string, sourceName: string, person = 'Sam'): ParsedBundle =>
  ({
    sourceName,
    blobs: new Map(),
    manifest: { exportedAt, device: { id: device, label: 'Phone', person }, site: { id: site } },
  }) as unknown as ParsedBundle

describe('addBundles (latest export per device + site wins)', () => {
  it('adds bundles from different devices or sites side by side', () => {
    const a = bundle('d1', 's1', '2026-12-17T10:00:00Z', 'a.zip')
    const b = bundle('d2', 's2', '2026-12-17T10:05:00Z', 'b.zip')
    const out = addBundles([a], [{ bundle: b, fileName: 'b.zip' }])
    expect(out.bundles).toEqual([a, b])
    expect(out.replaced).toEqual([])
    expect(out.skipped).toEqual([])
  })

  it('replaces an older export from the same device and site with the newer one', () => {
    const old = bundle('d1', 's1', '2026-12-17T10:00:00Z', 'old.zip')
    const next = bundle('d1', 's1', '2026-12-17T12:00:00Z', 'new.zip')
    const out = addBundles([old], [{ bundle: next, fileName: 'new.zip' }])
    expect(out.bundles).toEqual([next])
    expect(out.replaced[0]).toContain('new.zip')
    expect(out.replaced[0]).toContain('old.zip')
  })

  it('ignores an older export when a newer one is already loaded, in either order', () => {
    const next = bundle('d1', 's1', '2026-12-17T12:00:00Z', 'new.zip')
    const old = bundle('d1', 's1', '2026-12-17T10:00:00Z', 'old.zip')
    const out = addBundles([next], [{ bundle: old, fileName: 'old.zip' }])
    expect(out.bundles).toEqual([next])
    expect(out.skipped[0]).toContain('newer export')
    const both = addBundles([], [{ bundle: next, fileName: 'new.zip' }, { bundle: old, fileName: 'old.zip' }])
    expect(both.bundles).toEqual([next])
  })

  it('reports the exact same file loaded twice', () => {
    const a = bundle('d1', 's1', '2026-12-17T10:00:00Z', 'a.zip')
    const out = addBundles([a], [{ bundle: a, fileName: 'a.zip' }])
    expect(out.bundles).toEqual([a])
    expect(out.skipped[0]).toContain('already loaded')
  })

  it('keeps a student with two different local sites as two bundles', () => {
    const a = bundle('d1', 's1', '2026-12-17T10:00:00Z', 'a.zip')
    const b = bundle('d1', 's2', '2026-12-17T11:00:00Z', 'b.zip')
    expect(addBundles([a], [{ bundle: b, fileName: 'b.zip' }]).bundles).toHaveLength(2)
  })
})
