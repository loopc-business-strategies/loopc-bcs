import { expenseMonthLabel } from './expenseMonthFilterUtils'
import { toMoney, formatMoney } from '../../../utils/money'

function formatExportDate(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

/** Numeric amount for CSV/XLSX cells — not locale-formatted text. */
function exportMoneyNumber(value) {
  return toMoney(value)
}

function formatPct(value) {
  const n = Number(value || 0)
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`
}

function paymentFilterLabel(value) {
  if (!value || value === 'all') return 'All'
  return String(value).charAt(0).toUpperCase() + String(value).slice(1)
}

export function buildExpenseMonthExportPayload({
  items = [],
  year,
  monthIndex = '',
  filters = {},
} = {}) {
  const stamp = new Date().toISOString().slice(0, 10)
  const monthLabel = expenseMonthLabel(monthIndex).replace(/\s+/g, '-').toLowerCase()
  const rows = [
    ['Expense Register'],
    ['Generated', new Date().toLocaleString()],
    ['Year', String(year || '')],
    ['Month', expenseMonthLabel(monthIndex)],
    ['Date range', filters.startDate && filters.endDate ? `${filters.startDate} to ${filters.endDate}` : ''],
    ['Payment filter', paymentFilterLabel(filters.paymentSource)],
    ['Category filter', filters.category || 'All categories'],
    [],
    ['Date', 'Category', 'Description', 'Amount', 'Type', 'Account route', 'Ledger ref'],
  ]

  items.forEach((row) => {
    rows.push([
      formatExportDate(row.date),
      row.category || '',
      String(row.description || '').trim(),
      exportMoneyNumber(row.amount),
      row.paymentMethod || row.paymentSource || '',
      row.paymentRoute || `${row.fundingAccount || ''} → ${row.expenseAccount || ''}`,
      row.ledgerRef || row.referenceType || '',
    ])
  })

  return {
    rows,
    fileBase: `expenses-${year || 'year'}-${monthLabel}-${stamp}`,
    sheetName: 'Expenses',
  }
}

export function buildExpenseMomExportPayload({ year, monthRows = [], filters = {} } = {}) {
  const stamp = new Date().toISOString().slice(0, 10)
  const rows = [
    ['Expense Month-on-Month Summary'],
    ['Generated', new Date().toLocaleString()],
    ['Year', String(year || '')],
    ['Payment filter', paymentFilterLabel(filters.paymentSource)],
    ['Category filter', filters.category || 'All categories'],
    [],
    ['Month', 'Total Expenses', 'Transaction Count', 'Prior Month', 'Change', 'Change %'],
  ]

  monthRows.forEach((row) => {
    rows.push([
      row.label,
      exportMoneyNumber(row.total),
      String(row.count || 0),
      exportMoneyNumber(row.priorMonth),
      exportMoneyNumber(row.change),
      formatPct(row.changePct),
    ])
  })

  return {
    rows,
    fileBase: `expenses-mom-${year || 'year'}-${stamp}`,
    sheetName: 'MoM Summary',
  }
}

export function buildExpenseMonthlyReportsFileBase({ year, monthIndex = '' } = {}) {
  const stamp = new Date().toISOString().slice(0, 10)
  const monthLabel = expenseMonthLabel(monthIndex).replace(/\s+/g, '-').toLowerCase()
  return `expenses-monthly-${year || 'year'}-${monthLabel}-${stamp}`
}

function formatPdfAmount(value, currencyCode = 'USD') {
  return formatMoney(value, currencyCode)
}

function capitalizeReferenceType(value) {
  const text = String(value || 'journal').trim()
  if (!text) return 'journal'
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function splitPdfAccountRoute(routeText) {
  const route = String(routeText || '').trim()
  if (!route) return '—'
  const parts = route.split(/\s*→\s*/)
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `${parts[0]}\n-> ${parts[1]}`
  }
  return route
}

export function formatPdfAccountRoute(row = {}) {
  if (row.paymentRoute) return splitPdfAccountRoute(row.paymentRoute)
  const from = row.fundingAccount || '—'
  const to = row.expenseAccount || '—'
  return splitPdfAccountRoute(`${from} → ${to}`)
}

export function formatPdfLedgerCell(row = {}) {
  const refType = capitalizeReferenceType(row.referenceType)
  const ledgerRef = String(row.ledgerRef || '').trim()
  if (ledgerRef) return `${refType}\n${ledgerRef}`
  return refType
}

/** Rows for jsPDF autoTable body (expense register PDF). */
export function buildExpensesPdfTableBody(items = []) {
  return items.map((row) => [
    formatExportDate(row.date),
    row.category || '',
    String(row.description || '').trim(),
    formatPdfAmount(row.amount),
    row.paymentMethod || row.paymentSource || '',
    formatPdfAccountRoute(row),
    formatPdfLedgerCell(row),
  ])
}

export function buildExpensePdfMeta({
  year,
  monthIndex = '',
  filters = {},
  total = 0,
  exportedCount = 0,
  totalAmount = 0,
} = {}) {
  const generated = new Date().toLocaleString()
  const monthLabel = expenseMonthLabel(monthIndex)
  const dateRange = filters.startDate && filters.endDate
    ? `${filters.startDate} to ${filters.endDate}`
    : ''
  const payment = paymentFilterLabel(filters.paymentSource)
  const category = filters.category || 'All categories'
  const entries = `${exportedCount}${total > exportedCount ? ` of ${total}` : ''}`
  const totalLabel = formatPdfAmount(totalAmount)
  const lines = [
    `Generated: ${generated}`,
    `Year: ${year || '—'}`,
    `Month: ${monthLabel}`,
  ]
  if (dateRange) lines.push(`Date range: ${dateRange}`)
  lines.push(`Payment: ${payment}`)
  lines.push(`Category: ${category}`)
  lines.push(`Entries: ${entries}`)
  lines.push(`Total amount: ${totalLabel}`)
  return {
    title: 'Expense Report',
    lines,
    header: {
      generated,
      year: String(year || '—'),
      month: monthLabel,
      dateRange,
      payment,
      category,
      entries,
      totalAmount: totalLabel,
    },
    truncated: total > exportedCount,
    exportedCount,
    total,
    totalAmount,
  }
}

export function buildExpensePdfFileName({ year, monthIndex = '' } = {}) {
  const stamp = new Date().toISOString().slice(0, 10)
  const monthLabel = expenseMonthLabel(monthIndex).replace(/\s+/g, '-').toLowerCase()
  return `expenses-report-${year || 'year'}-${monthLabel}-${stamp}.pdf`
}

export function buildExpenseExcelFileName({ year, monthIndex = '' } = {}) {
  return buildExpensePdfFileName({ year, monthIndex }).replace(/\.pdf$/, '.xlsx')
}

export function formatExcelAccountRoute(row = {}) {
  if (row.paymentRoute) return String(row.paymentRoute).trim() || '—'
  const from = row.fundingAccount || '—'
  const to = row.expenseAccount || '—'
  return `${from} → ${to}`
}

export function formatExcelLedgerCell(row = {}) {
  return formatPdfLedgerCell(row).replace(/\n/g, ' ')
}

/** Same register report as the PDF, with numeric amounts for Excel. */
export function buildExpenseReportExcelPayload({
  items = [],
  meta = {},
  year,
  monthIndex = '',
  companyName = '',
} = {}) {
  const header = meta.header || {}
  const rows = items.map((row) => [
    formatExportDate(row.date),
    row.category || '',
    String(row.description || '').trim(),
    exportMoneyNumber(row.amount),
    row.paymentMethod || row.paymentSource || '',
    formatExcelAccountRoute(row),
    formatExcelLedgerCell(row),
  ])

  const headerPairs = [
    [`Year: ${header.year || year || '—'}`, `Month: ${header.month || expenseMonthLabel(monthIndex)}`],
    [`Payment: ${header.payment || 'All'}`, `Category: ${header.category || 'All categories'}`],
  ]
  if (header.dateRange) {
    headerPairs.push([`Date range: ${header.dateRange}`, header.generated ? `Generated: ${header.generated}` : ''])
  } else if (header.generated) {
    headerPairs.push([`Generated: ${header.generated}`, ''])
  }
  headerPairs.push([
    `Entries: ${header.entries || items.length}`,
    `Total amount: ${header.totalAmount || formatPdfAmount(meta.totalAmount)}`,
  ])

  return {
    companyName: companyName || '',
    title: meta.title || 'Expense Report',
    headerPairs,
    columns: ['Date', 'Category', 'Description', 'Amount', 'Type', 'Account Route', 'Ledger'],
    rows,
    totalAmount: Number(meta.totalAmount || 0),
    totalLabel: header.totalAmount || formatPdfAmount(meta.totalAmount),
    fileName: buildExpenseExcelFileName({ year, monthIndex }),
    sheetName: 'Expense Report',
  }
}
