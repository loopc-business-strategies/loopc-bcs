import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/src/api/dashboard', () => ({
  fetchDashboard: vi.fn(),
}))
vi.mock('@/src/api/currencies', () => ({
  fetchCurrencies: vi.fn(),
  resolveBaseCurrencyCode: vi.fn(() => 'USD'),
}))

import {
  dashboardCacheKey,
  peekDashboardCache,
  putDashboardCacheMemory,
} from '@/src/services/dashboardCache'

describe('dashboardCache', () => {
  beforeEach(() => {
    putDashboardCacheMemory('mg:reset', { success: true }, 'USD')
  })

  it('builds a stable company:user key', () => {
    expect(dashboardCacheKey('MG', 'abc')).toBe('mg:abc')
    expect(dashboardCacheKey(' mg ', 'x')).toBe('mg:x')
  })

  it('peek returns memory entry after put', () => {
    const key = dashboardCacheKey('mg', 'user-1')
    putDashboardCacheMemory(key, { success: true, bankBalances: [] }, 'USD')
    const hit = peekDashboardCache(key)
    expect(hit?.payload.success).toBe(true)
    expect(hit?.baseCurrencyCode).toBe('USD')
  })
})
