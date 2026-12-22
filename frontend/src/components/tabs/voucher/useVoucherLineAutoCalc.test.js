import { describe, expect, test, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useVoucherLineAutoCalc } from './useVoucherLineAutoCalc'

function renderAutoCalc() {
  return renderHook(() => useVoucherLineAutoCalc({
    token: '',
    canView: false,
    voucherType: 'purchase',
    voucherErpApi: { getInventoryProducts: vi.fn() },
    latestMetalRates: {},
    showLineForm: false,
    setLineForm: vi.fn(),
    baseCurrencyCode: 'USD',
  })).result.current
}

describe('useVoucherLineAutoCalc', () => {
  test('OZ-rate metal amount uses the exact ounces, not the 3-decimal display', () => {
    const { applyLineAutoCalc } = renderAutoCalc()
    const line = applyLineAutoCalc({ grossWeight: '200', purity: '1', metalRate: '4099.09', rateType: 'OZ' })
    expect(line.weightInOz).toBe('6.430')
    expect(Number(line.metalAmount)).toBeCloseTo(26357.76, 1)
  })

  test('USD metal line keeps full precision: 15.12g at $51.4107/oz = $24.9917 (302,400 UZS)', () => {
    const { result } = renderHook(() => useVoucherLineAutoCalc({
      token: '',
      canView: false,
      voucherType: 'purchase',
      voucherErpApi: { getInventoryProducts: vi.fn() },
      showLineForm: false,
      setLineForm: vi.fn(),
      headerMetalRate: '51.4107',
      baseCurrencyCode: 'USD',
    }))
    const line = result.current.applyLineAutoCalc({ grossWeight: '15.12', purity: '1', rateType: 'OZ' })
    expect(line.metalRate).toBe('51.4107')
    expect(Number(line.metalAmount)).toBeCloseTo(24.9917, 4)
    expect(Number(line.amountLC)).toBeCloseTo(24.9917, 4)
  })

  test('the rate typed next to UZS converts the line foreign amount and leaves the metal price in USD', () => {
    const { result } = renderHook(() => useVoucherLineAutoCalc({
      token: '',
      canView: false,
      voucherType: 'purchase',
      voucherErpApi: { getInventoryProducts: vi.fn() },
      latestMetalRates: {},
      showLineForm: false,
      setLineForm: vi.fn(),
      headerCurrCode: 'UZS',
      headerCurrRate: '11000',
      baseCurrencyCode: 'USD',
    }))
    const line = result.current.applyLineAutoCalc({ grossWeight: '10', purity: '0.999', metalRate: '4192.26', rateType: 'OZ', currCode: 'USD' })
    expect(line.metalRate).toBe('4192.26')
    expect(line.currRate).toBe('11000')
    expect(Number(line.amountLC)).toBeCloseTo(1346.5, 1)
    expect(line.amountFC).toBe(String(Math.round(Number(line.amountWithVAT) * 11000)))
  })

  test('the Price field replaces the live line rate', () => {
    const { result } = renderHook(() => useVoucherLineAutoCalc({
      token: '',
      canView: false,
      voucherType: 'purchase',
      voucherErpApi: { getInventoryProducts: vi.fn() },
      showLineForm: false,
      setLineForm: vi.fn(),
      headerMetalRate: '4100',
      baseCurrencyCode: 'USD',
    }))
    const line = result.current.applyLineAutoCalc({
      grossWeight: '100',
      purity: '1',
      metalRate: '4194.73',
      rateType: 'OZ',
    })
    expect(line.metalRate).toBe('4100')
    expect(Number(line.metalAmount)).toBeCloseTo(13181.81, 1)
  })

  test('premium is a rate per ounce', () => {
    const { applyLineAutoCalc } = renderAutoCalc()
    const line = applyLineAutoCalc({
      grossWeight: '100',
      purity: '1',
      metalRate: '4100',
      rateType: 'OZ',
      premiumValue: '100',
    })
    expect(line.weightInOz).toBe('3.215')
    expect(Number(line.premiumAmount)).toBeCloseTo(321.51, 1)
    expect(Number(line.totalAmount)).toBeCloseTo(13503.32, 1)
  })

  test('negative premium per ounce is treated as a discount', () => {
    const { applyLineAutoCalc } = renderAutoCalc()
    const line = applyLineAutoCalc({
      grossWeight: '100',
      purity: '1',
      metalRate: '4100',
      rateType: 'OZ',
      premiumValue: '-100',
    })
    expect(line.weightInOz).toBe('3.215')
    expect(Number(line.premiumAmount)).toBeCloseTo(-321.51, 1)
    expect(Number(line.totalAmount)).toBeCloseTo(12860.3, 1)
  })
})
