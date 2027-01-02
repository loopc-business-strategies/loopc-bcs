const { buildNextYearOpenings, findRetainedEarningsAccount, yearLedgerDateMatch } = require('../services/erpAccounting/yearOpeningService')
const { parseFinancialYear, financialYearBounds, readRequestFinancialYear } = require('../utils/financialYearContext')

describe('yearOpeningService carry forward', () => {
  const accounts = [
    { _id: 'cash', accountCode: '1000', accountName: 'Cash', accountType: 'Asset' },
    { _id: 'capital', accountCode: '3000', accountName: 'Share Capital', accountType: 'Equity' },
    { _id: 're', accountCode: '3100', accountName: 'Retained Earnings', accountType: 'Equity' },
    { _id: 'sales', accountCode: '4000', accountName: 'Sales', accountType: 'Income' },
    { _id: 'rent', accountCode: '6200', accountName: 'Rent', accountType: 'Expense' },
  ]

  const closings = new Map([
    ['cash', { closing: 1000 }],
    ['capital', { closing: -600 }],
    ['re', { closing: -100 }],
    ['sales', { closing: -800 }],
    ['rent', { closing: 500 }],
  ])

  test('closes income and expense into retained earnings and carries other balances', () => {
    const retained = findRetainedEarningsAccount(accounts)
    const carried = buildNextYearOpenings(accounts, closings, retained)
    const byCode = Object.fromEntries(carried.openings.map((row) => [row.accountCode, row.openingBalance]))

    expect(carried.profitAndLoss).toBe(-300)
    expect(byCode['1000']).toBe(1000)
    expect(byCode['3000']).toBe(-600)
    expect(byCode['3100']).toBe(-400)
    expect(byCode['4000']).toBe(0)
    expect(byCode['6200']).toBe(0)
  })

  test('requires retained earnings when profit and loss is not zero', () => {
    expect(() => buildNextYearOpenings(accounts, closings, null)).toThrow(/Retained Earnings/)
  })

  test('year ledger dates stay inside the selected financial year', () => {
    const match = yearLedgerDateMatch(
      {
        active: true,
        bounds: financialYearBounds(2027),
      },
      { $gte: new Date('2026-06-01T00:00:00.000Z'), $lte: new Date('2027-03-31T23:59:59.999Z') },
    )
    expect(match.$gte.toISOString()).toBe('2027-01-01T00:00:00.000Z')
    expect(match.$lte.toISOString()).toBe('2027-03-31T23:59:59.999Z')
  })
})

describe('financialYearContext', () => {
  test('reads the login year from the request header', () => {
    expect(parseFinancialYear('2027')).toBe(2027)
    expect(readRequestFinancialYear({ headers: { 'x-financial-year': '2026' } })).toBe(2026)
    expect(financialYearBounds(2027).startDate.toISOString()).toBe('2027-01-01T00:00:00.000Z')
  })
})
