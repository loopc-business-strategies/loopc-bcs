import { describe, expect, test } from 'vitest'
import { resolveSalaryForMonthKey } from './salaryForMonth'

// Same payroll formulas as HRTab: prorate by worked days, 12% personal and social tax, net = accumulated - personal tax.
const round2 = (v) => Math.round(Number(v) * 100) / 100
function payrollFor(emp, monthKey, calendarDays, workedDays) {
  const { salaryAgreed, rebate } = resolveSalaryForMonthKey(emp, monthKey)
  const prorate = (amount) => (amount === null ? null
    : workedDays >= calendarDays ? round2(amount) : round2((amount / calendarDays) * workedDays))
  const accumulated = prorate(salaryAgreed)
  const personalTax = round2(accumulated * 0.12)
  return {
    salaryAgreed,
    rebate,
    accumulated,
    rebateAccumulated: prorate(rebate),
    personalTax,
    socialTax: round2(accumulated * 0.12),
    netPayable: round2(accumulated - personalTax),
  }
}

const employees = [
  { code: 'T-1', nov: 5650000, dec: 11200000, jan: 12000000, rebateDec: 5000000, novDays: 30 },
  { code: 'T-2', nov: 4472000, dec: 6000000, jan: 6500000, rebateDec: null, novDays: 22 },
  { code: 'T-3', nov: 3000000, dec: 3500000, jan: 3200000, rebateDec: 1000000, novDays: 15 },
]

describe('resolveSalaryForMonthKey', () => {
  test.each(employees)('$code: December and January changes leave November payroll unchanged', (c) => {
    const novOnly = {
      salaryAgreed: c.nov,
      rebate: null,
      salaryHistory: [{ effectiveMonth: '2026-10', salaryAgreed: c.nov, rebate: null }],
    }
    const novBefore = payrollFor(novOnly, '2026-11', 30, c.novDays)

    const afterDecAndJan = {
      salaryAgreed: c.jan,
      rebate: c.rebateDec,
      salaryHistory: [
        { effectiveMonth: '2027-01', salaryAgreed: c.jan, rebate: c.rebateDec },
        { effectiveMonth: '2026-10', salaryAgreed: c.nov, rebate: null },
        { effectiveMonth: '2026-12', salaryAgreed: c.dec, rebate: c.rebateDec },
      ],
    }

    expect(payrollFor(afterDecAndJan, '2026-11', 30, c.novDays)).toEqual(novBefore)
    expect(resolveSalaryForMonthKey(afterDecAndJan, '2026-12')).toEqual({ salaryAgreed: c.dec, rebate: c.rebateDec })
    expect(resolveSalaryForMonthKey(afterDecAndJan, '2027-01')).toEqual({ salaryAgreed: c.jan, rebate: c.rebateDec })
    expect(resolveSalaryForMonthKey(afterDecAndJan, '2027-06')).toEqual({ salaryAgreed: c.jan, rebate: c.rebateDec })
  })

  test('months before the first history entry use that entry, not the latest salary', () => {
    const emp = {
      salaryAgreed: 11200000,
      rebate: 5000000,
      salaryHistory: [
        { effectiveMonth: '2026-10', salaryAgreed: 5650000, rebate: null },
        { effectiveMonth: '2026-12', salaryAgreed: 11200000, rebate: 5000000 },
      ],
    }
    expect(resolveSalaryForMonthKey(emp, '2026-09')).toEqual({ salaryAgreed: 5650000, rebate: null })
  })

  test('employees without history keep using their single salary', () => {
    expect(resolveSalaryForMonthKey({ salaryAgreed: 4000000, rebate: 200000 }, '2026-11'))
      .toEqual({ salaryAgreed: 4000000, rebate: 200000 })
  })
})
