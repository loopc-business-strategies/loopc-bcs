import { describe, expect, it } from 'vitest'
import { weeklyRecordCounts } from './LoopcSoftwareOverview'

describe('loopc weekly records', () => {
  it('counts tasks in the last eight weeks and ignores older ones', () => {
    const now = new Date('2026-12-26T12:00:00')
    const weeks = weeklyRecordCounts([
      { createdAt: '2026-12-24T08:00:00' },
      { createdAt: '2026-12-20T08:00:00' },
      { createdAt: '2026-10-01T08:00:00' },
    ], now)

    expect(weeks).toHaveLength(8)
    expect(weeks.at(-1).count).toBe(1)
    expect(weeks.at(-2).count).toBe(1)
    expect(weeks.reduce((sum, week) => sum + week.count, 0)).toBe(2)
  })
})
