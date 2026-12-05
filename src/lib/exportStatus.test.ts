import { describe, expect, it } from 'vitest'
import { computeExportStatus } from './exportStatus'

const obs = (siteId: string, updatedAt: string) => ({ siteId, createdAt: updatedAt, updatedAt })

describe('computeExportStatus', () => {
  const t1 = '2026-12-01T10:00:00Z'
  const t2 = '2026-12-02T10:00:00Z'

  it('marks a site with no observations as empty', () => {
    const m = computeExportStatus([{ id: 'a' }], [])
    expect(m.get('a')?.state).toBe('empty')
  })

  it('marks observations never exported as never', () => {
    const m = computeExportStatus([{ id: 'a' }], [obs('a', t1)])
    expect(m.get('a')).toMatchObject({ state: 'never', observationCount: 1 })
  })

  it('is exported when nothing changed after the export', () => {
    const m = computeExportStatus([{ id: 'a', lastExportedAt: t2 }], [obs('a', t1)])
    expect(m.get('a')?.state).toBe('exported')
  })

  it('is changed when an observation was edited after the export', () => {
    const m = computeExportStatus([{ id: 'a', lastExportedAt: t1 }], [obs('a', t1), obs('a', t2)])
    expect(m.get('a')).toMatchObject({ state: 'changed', observationCount: 2 })
  })

  it('keeps sites independent', () => {
    const m = computeExportStatus(
      [{ id: 'a', lastExportedAt: t2 }, { id: 'b' }],
      [obs('a', t1), obs('b', t1)],
    )
    expect(m.get('a')?.state).toBe('exported')
    expect(m.get('b')?.state).toBe('never')
  })
})
