import { expect, it } from 'vitest'
import { formatDate } from './format'

it('shows a date-only value as that calendar day, west of UTC too', () => {
  const tz = process.env.TZ
  process.env.TZ = 'America/Denver'
  expect(formatDate('2026-01-05')).toContain('5')
  expect(formatDate('2026-01-05')).not.toContain('4')
  process.env.TZ = tz
})
