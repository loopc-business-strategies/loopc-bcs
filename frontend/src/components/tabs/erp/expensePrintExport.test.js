import { describe, expect, it } from 'vitest'
import {
  buildExpenseExcelFileName,
  buildExpensePdfFileName,
  buildExpensePdfMeta,
  buildExpenseReportExcelPayload,
  buildExpensesPdfTableBody,
  formatPdfAccountRoute,
  formatPdfLedgerCell,
} from './expenseExportHelpers'

describe('formatPdfAccountRoute', () => {
  it('splits paymentRoute at arrow into two lines', () => {
    const route = 'Bank Account Director (111100) → Gpay/Paytm (55500)'
    expect(formatPdfAccountRoute({ paymentRoute: route })).toBe(
      'Bank Account Director (111100)\n-> Gpay/Paytm (55500)',
    )
  })

  it('builds fallback route from funding and expense accounts', () => {
    expect(formatPdfAccountRoute({
      fundingAccount: 'HSBC Current (1010)',
      expenseAccount: 'Operating Expenses (6100)',
    })).toBe('HSBC Current (1010)\n-> Operating Expenses (6100)')
  })
})

describe('formatPdfLedgerCell', () => {
  it('includes reference type and ledger ref on separate lines', () => {
    expect(formatPdfLedgerCell({
      referenceType: 'bank_jv',
      ledgerRef: 'JV-2026/0006',
    })).toBe('Bank_jv\nJV-2026/0006')
  })

  it('returns capitalized reference type when ledger ref is missing', () => {
    expect(formatPdfLedgerCell({ referenceType: 'journal' })).toBe('Journal')
  })
})

describe('buildExpensesPdfTableBody', () => {
  it('maps register rows to PDF table columns', () => {
    const body = buildExpensesPdfTableBody([{
      date: '2026-07-01T00:00:00.000Z',
      category: 'Travel',
      description: 'Client lunch',
      amount: 120.5,
      paymentMethod: 'Bank',
      paymentRoute: 'HSBC (1010) → Travel (6200)',
      referenceType: 'journal',
      ledgerRef: 'JV-100',
    }])
    expect(body).toHaveLength(1)
    expect(body[0][1]).toBe('Travel')
    expect(body[0][3]).toBe('USD 120.50')
    expect(body[0][5]).toBe('HSBC (1010)\n-> Travel (6200)')
    expect(body[0][6]).toBe('Journal\nJV-100')
  })
})

describe('buildExpensePdfMeta', () => {
  it('includes active filter labels', () => {
    const meta = buildExpensePdfMeta({
      year: 2026,
      monthIndex: '6',
      filters: {
        startDate: '2026-07-01',
        endDate: '2026-07-06',
        paymentSource: 'bank',
        category: 'Travel',
      },
      total: 5,
      exportedCount: 5,
      totalAmount: 500,
    })
    expect(meta.title).toBe('Expense Report')
    expect(meta.lines.some((line) => line.includes('July'))).toBe(true)
    expect(meta.lines.some((line) => line.includes('Bank'))).toBe(true)
    expect(meta.lines.some((line) => line.includes('Travel'))).toBe(true)
    expect(meta.lines.some((line) => line.includes('2026-07-01'))).toBe(true)
    expect(meta.header.year).toBe('2026')
    expect(meta.header.month).toBe('July')
    expect(meta.header.payment).toBe('Bank')
    expect(meta.header.category).toBe('Travel')
  })
})

describe('buildExpensePdfFileName', () => {
  it('builds a pdf filename with year and month', () => {
    const name = buildExpensePdfFileName({ year: 2026, monthIndex: '6' })
    expect(name).toMatch(/^expenses-report-2026-july-\d{4}-\d{2}-\d{2}\.pdf$/)
  })
})

describe('buildExpenseReportExcelPayload', () => {
  it('keeps the same report header and numeric amounts as the PDF', () => {
    const meta = buildExpensePdfMeta({
      year: 2026,
      monthIndex: '',
      filters: {
        startDate: '2026-01-01',
        endDate: '2026-12-30',
        paymentSource: 'all',
        category: '',
      },
      total: 1,
      exportedCount: 1,
      totalAmount: 120.5,
    })
    const payload = buildExpenseReportExcelPayload({
      items: [{
        date: '2026-07-01T00:00:00.000Z',
        category: 'Travel',
        description: 'Client lunch',
        amount: 120.5,
        paymentMethod: 'Bank',
        paymentRoute: 'HSBC (1010) → Travel (6200)',
        referenceType: 'journal',
        ledgerRef: 'JV-100',
      }],
      meta,
      year: 2026,
      companyName: 'MODERN GOLD JEWELRY MANUFACTURING',
    })

    expect(payload.title).toBe('Expense Report')
    expect(payload.headerPairs[0]).toEqual(['Year: 2026', 'Month: All months'])
    expect(payload.headerPairs[1]).toEqual(['Payment: All', 'Category: All categories'])
    expect(payload.headerPairs[3][1]).toBe('Total amount: USD 120.50')
    expect(payload.rows[0][3]).toBe(120.5)
    expect(payload.rows[0][5]).toBe('HSBC (1010) → Travel (6200)')
    expect(payload.rows[0][6]).toBe('Journal JV-100')
    expect(payload.fileName).toMatch(/^expenses-report-2026-all-months-\d{4}-\d{2}-\d{2}\.xlsx$/)
    expect(buildExpenseExcelFileName({ year: 2026, monthIndex: '' })).toBe(payload.fileName)
  })
})
