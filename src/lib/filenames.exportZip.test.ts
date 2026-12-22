import { describe, expect, it } from 'vitest'
import { exportZipName } from './filenames'

describe('exportZipName', () => {
  it('uses first name and site name', () => {
    expect(exportZipName('Creed McCord', 'UU0012 - Acme Foundry')).toBe('Creed - UU0012 - Acme Foundry.zip')
  })
  it('strips characters that are illegal in OneDrive/Windows names', () => {
    expect(exportZipName('Ben', 'BP0004 - A/B: "Plant"?')).toBe('Ben - BP0004 - A B Plant.zip')
  })
  it('falls back when name or site is blank', () => {
    expect(exportZipName('', '')).toBe('Unnamed - Site.zip')
    expect(exportZipName('  Noah  ', undefined)).toBe('Noah - Site.zip')
  })
  it('caps very long site names', () => {
    expect(exportZipName('Ana', 'x'.repeat(200)).length).toBeLessThanOrEqual('Ana - .zip'.length + 80)
  })
})
