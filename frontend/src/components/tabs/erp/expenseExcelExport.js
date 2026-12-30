import { buildExpenseReportExcelPayload } from './expenseExportHelpers'
import { downloadBlob } from './exportHelpers'
import { getTenantBranding, resolveTenantFromHostname, resolveTenantFromSearch } from '../../../config/tenantBranding'

const COLUMN_WIDTHS = [16, 24, 48, 16, 12, 52, 24]

function resolveExpenseExcelBranding(branding) {
  if (branding?.logoUrl || branding?.companyName) return branding
  if (typeof window === 'undefined') return getTenantBranding('mg')
  const tenant = resolveTenantFromSearch(window.location.search, null)
    || resolveTenantFromHostname(window.location.hostname, 'mg')
  return getTenantBranding(tenant || 'mg')
}

function accentArgb(hex) {
  const value = String(hex || '').replace('#', '')
  if (value.length < 6) return 'FF9A3412'
  return `FF${value.slice(0, 6).toUpperCase()}`
}

export async function exportExpenseRegisterExcel({
  items = [],
  meta = {},
  year,
  monthIndex = '',
  branding = null,
} = {}) {
  const tenant = resolveExpenseExcelBranding(branding)
  const payload = buildExpenseReportExcelPayload({
    items,
    meta,
    year,
    monthIndex,
    companyName: tenant.companyName || tenant.displayName || '',
  })
  const { loadExcel } = await import('./lazyExportLibs')
  const ExcelJS = await loadExcel()
  const workbook = new ExcelJS.Workbook()
  workbook.creator = payload.companyName || 'Expense Report'
  const sheet = workbook.addWorksheet(payload.sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const accent = accentArgb(tenant.colors?.brandDark || tenant.colors?.brandPrimary || '#9A3412')

  payload.columns.forEach((_, index) => {
    sheet.getColumn(index + 1).width = COLUMN_WIDTHS[index]
  })

  const companyRow = sheet.addRow([payload.companyName])
  companyRow.font = { bold: true, size: 12, color: { argb: accent } }
  const titleRow = sheet.addRow([payload.title])
  titleRow.font = { bold: true, size: 18, color: { argb: 'FF111827' } }
  sheet.addRow([])

  payload.headerPairs.forEach(([left, right]) => {
    const row = sheet.addRow([left, '', right])
    row.font = { size: 10, color: { argb: 'FF111827' } }
  })
  sheet.addRow([])

  const headRow = sheet.addRow(payload.columns)
  headRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headRow.alignment = { vertical: 'middle' }
  headRow.eachCell((cell, colNumber) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: accent } }
    if (colNumber === 4) cell.alignment = { horizontal: 'right', vertical: 'middle' }
  })
  sheet.views = [{ state: 'frozen', ySplit: headRow.number }]

  payload.rows.forEach((values, index) => {
    const row = sheet.addRow(values)
    row.alignment = { vertical: 'top', wrapText: true }
    const amountCell = row.getCell(4)
    amountCell.numFmt = '#,##0.00'
    amountCell.alignment = { horizontal: 'right', vertical: 'top' }
    if (index % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } }
      })
    }
  })

  sheet.addRow([])
  const totalRow = sheet.addRow(['Report total', '', '', payload.totalAmount])
  totalRow.font = { bold: true, size: 11, color: { argb: 'FF111827' } }
  totalRow.getCell(4).numFmt = '#,##0.00'
  totalRow.getCell(4).alignment = { horizontal: 'right' }

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    payload.fileName,
  )
}
