import { buildExpensePdfFileName, buildExpensesPdfTableBody } from './expenseExportHelpers'
import { createLogoRenderAsset } from './ERPBrandingUtils'
import { loadPdfTools } from './lazyExportLibs'
import { ensurePdfUnicodeFonts, PDF_FALLBACK_FONT_FAMILY } from './pdfUnicodeFont'
import { formatMoney } from '../../../utils/money'
import { getTenantBranding, resolveTenantFromHostname, resolveTenantFromSearch } from '../../../config/tenantBranding'

const MARGIN = 28
const INK = [17, 24, 39]
const MUTED = [55, 65, 81]

function formatPdfAmount(value, currencyCode = 'USD') {
  return formatMoney(value, currencyCode)
}

function hexToRgb(hex) {
  const value = String(hex || '').replace('#', '')
  if (value.length < 6) return [154, 52, 18]
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ]
}

function resolveExpensePdfBranding(branding) {
  if (branding?.logoUrl || branding?.companyName) return branding
  if (typeof window === 'undefined') return getTenantBranding('mg')
  const tenant = resolveTenantFromSearch(window.location.search, null)
    || resolveTenantFromHostname(window.location.hostname, 'mg')
  return getTenantBranding(tenant || 'mg')
}

function drawMetaPair(doc, fontFamily, left, right, y, rightX) {
  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...INK)
  doc.text(left, MARGIN, y)
  if (right) doc.text(right, rightX, y)
}

export async function exportExpenseRegisterPdf({
  items = [],
  meta = {},
  year,
  monthIndex = '',
  branding = null,
} = {}) {
  const { jsPDF, autoTable } = await loadPdfTools()
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  const fontFamily = await ensurePdfUnicodeFonts(doc) || PDF_FALLBACK_FONT_FAMILY
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const contentWidth = pageWidth - MARGIN * 2
  const tenant = resolveExpensePdfBranding(branding)
  const accent = hexToRgb(tenant.colors?.brandDark || tenant.colors?.brandPrimary || '#9A3412')
  const header = meta.header || {}

  doc.setFillColor(...accent)
  doc.rect(0, 0, pageWidth, 8, 'F')

  const logoWidth = 132
  const logoHeight = 50
  const logoAsset = await createLogoRenderAsset(
    tenant.logoUrl || tenant.logoImage,
    logoWidth,
    logoHeight,
    'contain',
    { renderScale: 2 },
  )

  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...accent)
  doc.text(String(tenant.companyName || tenant.displayName || 'MG'), MARGIN, 32)

  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(18)
  doc.setTextColor(...INK)
  doc.text(meta.title || 'Expense Report', MARGIN, 54)

  const leftLines = [
    `Year: ${header.year || year || '—'}`,
    `Payment: ${header.payment || 'All'}`,
    header.dateRange ? `Date range: ${header.dateRange}` : (header.generated ? `Generated: ${header.generated}` : ''),
    `Entries: ${header.entries || items.length}`,
  ].filter(Boolean)
  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(10)
  const leftWidth = Math.max(...leftLines.map((line) => doc.getTextWidth(line)))
  const rightX = MARGIN + leftWidth + 28

  let metaY = 76
  drawMetaPair(doc, fontFamily, `Year: ${header.year || year || '—'}`, `Month: ${header.month || 'All months'}`, metaY, rightX)
  metaY += 16
  drawMetaPair(doc, fontFamily, `Payment: ${header.payment || 'All'}`, `Category: ${header.category || 'All categories'}`, metaY, rightX)
  metaY += 16
  if (header.dateRange) {
    drawMetaPair(doc, fontFamily, `Date range: ${header.dateRange}`, header.generated ? `Generated: ${header.generated}` : '', metaY, rightX)
    metaY += 16
  } else if (header.generated) {
    drawMetaPair(doc, fontFamily, `Generated: ${header.generated}`, '', metaY, rightX)
    metaY += 16
  }
  drawMetaPair(
    doc,
    fontFamily,
    `Entries: ${header.entries || items.length}`,
    `Total amount: ${header.totalAmount || formatPdfAmount(meta.totalAmount)}`,
    metaY,
    rightX,
  )
  metaY += 16

  const headerTop = 16
  const logoY = headerTop + Math.max(0, (metaY - headerTop - logoHeight) / 2)
  if (logoAsset && String(logoAsset).startsWith('data:image/')) {
    try {
      doc.addImage(logoAsset, 'PNG', pageWidth - MARGIN - logoWidth, logoY, logoWidth, logoHeight, undefined, 'FAST')
    } catch {
      // Keep the report usable if the logo cannot be embedded.
    }
  }

  doc.setDrawColor(229, 231, 235)
  doc.setLineWidth(0.8)
  doc.line(MARGIN, metaY, pageWidth - MARGIN, metaY)

  const columnWidths = {
    0: 82,
    1: 108,
    2: 196,
    3: 92,
    4: 54,
    5: 168,
    6: contentWidth - (82 + 108 + 196 + 92 + 54 + 168),
  }

  autoTable(doc, {
    head: [['Date', 'Category', 'Description', 'Amount', 'Type', 'Account Route', 'Ledger']],
    body: buildExpensesPdfTableBody(items),
    startY: metaY + 10,
    tableWidth: contentWidth,
    showHead: 'everyPage',
    styles: {
      font: fontFamily,
      fontSize: 9,
      cellPadding: { top: 5, right: 5, bottom: 5, left: 5 },
      overflow: 'linebreak',
      textColor: INK,
      valign: 'middle',
      lineColor: [229, 231, 235],
      lineWidth: 0.3,
    },
    bodyStyles: { valign: 'top' },
    headStyles: {
      fillColor: accent,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      font: fontFamily,
      fontSize: 9,
      cellPadding: { top: 6, right: 5, bottom: 6, left: 5 },
    },
    alternateRowStyles: { fillColor: [249, 250, 251] },
    columnStyles: {
      0: { cellWidth: columnWidths[0] },
      1: { cellWidth: columnWidths[1] },
      2: { cellWidth: columnWidths[2], overflow: 'linebreak' },
      3: { cellWidth: columnWidths[3], halign: 'right', overflow: 'visible' },
      4: { cellWidth: columnWidths[4] },
      5: { cellWidth: columnWidths[5], overflow: 'linebreak' },
      6: { cellWidth: columnWidths[6], overflow: 'linebreak' },
    },
    margin: { left: MARGIN, right: MARGIN, top: 28, bottom: 32 },
    didDrawPage: (data) => {
      doc.setFont(fontFamily, 'normal')
      doc.setFontSize(8)
      doc.setTextColor(...MUTED)
      doc.text(`Page ${data.pageNumber}`, pageWidth - MARGIN, pageHeight - 16, { align: 'right' })
    },
  })

  const finalY = doc.lastAutoTable?.finalY || metaY + 40
  const totalY = finalY + 22 > pageHeight - 36 ? (doc.addPage(), 40) : finalY + 22
  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...INK)
  doc.text(`Report total: ${formatPdfAmount(meta.totalAmount)}`, MARGIN, totalY)
  if (meta.truncated) {
    doc.setFont(fontFamily, 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...MUTED)
    doc.text(`Showing ${meta.exportedCount} of ${meta.total} entries.`, MARGIN, totalY + 14)
  }

  doc.save(buildExpensePdfFileName({ year, monthIndex }))
}
