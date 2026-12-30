import { describe, expect, it } from 'vitest'
import { buildExpenseChartExportMeta, chooseTrendLabelMode, isTrendBarActive, resolveChartColor, roundTopBarRadius, shortTrendMonth } from './expenseChartExport'

describe('expense chart export', () => {
  it('builds a dated chart file name from the selected year', () => {
    const meta = buildExpenseChartExportMeta({ year: '2026', periodLabel: 'All months', trendLabel: 'Monthly Expenses' })
    expect(meta.fileBase).toMatch(/^expenses-charts-2026-/)
    expect(meta.title).toBe('Expense Charts')
  })

  it('keeps a plain color and falls back for css variables outside the browser paint', () => {
    expect(resolveChartColor('#49B68D', 1)).toBe('#49B68D')
    expect(resolveChartColor('var(--missing-color)', 2)).toBe('#A8D8C0')
  })

  it('shortens month labels when a trend slot is too narrow for the full text', () => {
    expect(shortTrendMonth({ label: 'Jul 2026', month: 'Jul' })).toBe('Jul')
    expect(chooseTrendLabelMode(40).useShortMonth).toBe(true)
    expect(chooseTrendLabelMode(40).month).toBe('Jul')
    expect(chooseTrendLabelMode(90).useShortMonth).toBe(false)
    expect(chooseTrendLabelMode(40).useCompactAmount).toBe(true)
    expect(chooseTrendLabelMode(90).useCompactAmount).toBe(false)
  })

  it('highlights the peak month unless a month is selected', () => {
    expect(isTrendBarActive({ monthIndex: 11 }, { peakMonthIndex: 11 })).toBe(true)
    expect(isTrendBarActive({ monthIndex: 6 }, { peakMonthIndex: 11 })).toBe(false)
    expect(isTrendBarActive({ monthIndex: 6 }, { selectedMonthIndex: 6, peakMonthIndex: 11 })).toBe(true)
    expect(isTrendBarActive({ monthIndex: 11 }, { selectedMonthIndex: 6, peakMonthIndex: 11 })).toBe(false)
  })

  it('rounds the bar top to half the bar width', () => {
    expect(roundTopBarRadius(36, 120)).toBe(18)
    expect(roundTopBarRadius(36, 8)).toBe(8)
  })
})
