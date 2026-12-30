import { downloadBlob, downloadCsv, downloadXlsxSheets } from './exportHelpers'
import { loadPdfTools } from './lazyExportLibs'
import { formatMoney } from '../../../utils/money'

const FALLBACK_COLORS = ['#1E3A8A', '#49B68D', '#A8D8C0', '#15A8E2', '#6366F1', '#D97706']

export function resolveChartColor(color, index = 0) {
  const raw = String(color || '').trim()
  const variable = raw.match(/^var\((--[^)]+)\)$/)
  if (variable && typeof document !== 'undefined') {
    const resolved = getComputedStyle(document.documentElement).getPropertyValue(variable[1]).trim()
    if (resolved) return resolved
  }
  if (raw && !raw.startsWith('var(')) return raw
  return FALLBACK_COLORS[index % FALLBACK_COLORS.length]
}

export function buildExpenseChartExportMeta({
  year = '',
  periodLabel = '',
  trendLabel = 'Monthly Expenses',
  category = '',
  paymentSource = 'all',
} = {}) {
  const stamp = new Date().toISOString().slice(0, 10)
  const lines = [
    `Generated: ${new Date().toLocaleString()}`,
    `Year: ${year || '—'}`,
    `Period: ${periodLabel || 'All months'}`,
    `Trend: ${trendLabel}`,
    `Category: ${category || 'All categories'}`,
    `Payment: ${!paymentSource || paymentSource === 'all' ? 'All' : paymentSource}`,
  ]
  return {
    title: 'Expense Charts',
    lines,
    fileBase: `expenses-charts-${year || 'year'}-${stamp}`,
  }
}

export function buildExpenseChartWorkbookRows({
  segments = [],
  trend = [],
  total = 0,
  meta = {},
} = {}) {
  const categoryRows = [
    ['Expense Breakdown'],
    ...(meta.lines || []).map((line) => [line]),
    ['Total', Number(total || 0)],
    [],
    ['Category', 'Percent', 'Amount'],
    ...segments.map((seg) => [
      seg.label || '',
      `${Number(seg.pct || 0).toFixed(1)}%`,
      Number(seg.value || 0),
    ]),
  ]
  const monthlyRows = [
    ['Monthly Trend'],
    [],
    ['Month', 'Amount'],
    ...trend.map((row) => [row.label || row.month || '', Number(row.amount || 0)]),
  ]
  return { categoryRows, monthlyRows }
}

export function shortTrendMonth(row = {}) {
  if (row.month) return String(row.month)
  const label = String(row.label || '').trim()
  return label.split(/\s+/)[0] || label
}

export function fullTrendMonth(row = {}) {
  return String(row.label || row.month || '').trim()
}

export function compactTrendAmount(value, currencyCode = 'USD') {
  const code = String(currencyCode || 'USD').trim().toUpperCase() || 'USD'
  const amount = Number(value || 0)
  if (!Number.isFinite(amount)) return formatMoney(0, code)
  if (Math.abs(amount) >= 1000000) return `${code} ${(amount / 1000000).toFixed(1)}m`
  if (Math.abs(amount) >= 1000) return `${code} ${(amount / 1000).toFixed(amount >= 10000 ? 0 : 1)}k`
  return formatMoney(amount, code)
}

export function chooseTrendLabelMode(slotWidth, sampleMonth = 'Jul 2026', sampleAmount = 'USD 0.00') {
  const width = Number(slotWidth) || 0
  const month = width >= 62 ? sampleMonth : shortTrendMonth({ label: sampleMonth })
  const amountFits = width >= Math.max(54, sampleAmount.length * 6.2)
  return {
    month,
    useShortMonth: month !== sampleMonth,
    useCompactAmount: !amountFits,
  }
}

function fitCanvasText(ctx, text, maxWidth) {
  const value = String(text || '')
  if (ctx.measureText(value).width <= maxWidth) return value
  let clipped = value
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1)
  }
  return `${clipped}…`
}

export function roundTopBarRadius(width, height) {
  return Math.min(Number(width) / 2, Number(height))
}

function fillRoundTopBar(ctx, x, y, width, height) {
  const radius = roundTopBarRadius(width, height)
  ctx.beginPath()
  ctx.moveTo(x, y + height)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.lineTo(x + width - radius, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius)
  ctx.lineTo(x + width, y + height)
  ctx.closePath()
  ctx.fill()
}

function drawDonut(ctx, segments, total, cx, cy, radius, stroke) {
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.strokeStyle = '#EEF2F7'
  ctx.lineWidth = stroke
  ctx.stroke()

  let angle = -Math.PI / 2
  segments.forEach((seg, index) => {
    const share = total > 0 ? Number(seg.value || 0) / total : 0
    const sweep = share * Math.PI * 2
    if (sweep <= 0.01) return
    ctx.beginPath()
    ctx.arc(cx, cy, radius, angle, angle + sweep)
    ctx.strokeStyle = resolveChartColor(seg.color, index)
    ctx.lineWidth = stroke
    ctx.lineCap = 'butt'
    ctx.stroke()
    angle += sweep
  })
}

export function resolveTrendBarColors() {
  if (typeof document === 'undefined') {
    return { active: '#9A3412', inactive: 'rgba(154, 52, 18, 0.22)' }
  }
  const styles = getComputedStyle(document.documentElement)
  const active = styles.getPropertyValue('--purple').trim()
    || styles.getPropertyValue('--brand-dark').trim()
    || '#9A3412'
  const rgb = styles.getPropertyValue('--purple-rgb').trim()
    || styles.getPropertyValue('--brand-rgb').trim()
    || '154, 52, 18'
  return { active, inactive: `rgba(${rgb}, 0.22)` }
}

export function isTrendBarActive(row = {}, { selectedMonthIndex = -1, peakMonthIndex = -1 } = {}) {
  const rowMonthIndex = row.monthIndex ?? -1
  if (selectedMonthIndex >= 0) return rowMonthIndex === selectedMonthIndex
  return peakMonthIndex >= 0 && rowMonthIndex === peakMonthIndex
}

export function renderExpenseChartsCanvas({
  segments = [],
  trend = [],
  total = 0,
  currencyCode = 'USD',
  meta = {},
  selectedMonthIndex = -1,
  peakMonthIndex = -1,
} = {}) {
  const width = 1120
  const legendRows = Math.max(segments.length, 1)
  const breakdownBottom = 188 + legendRows * 30
  const trendTitleY = Math.max(breakdownBottom, 390) + 28
  const chartTop = trendTitleY + 36
  const height = 792
  const chartBottom = height - 64
  const canvas = document.createElement('canvas')
  canvas.width = width * 2
  canvas.height = height * 2
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = '#111827'
  ctx.font = '700 22px Helvetica, Arial, sans-serif'
  ctx.fillText(meta.title || 'Expense Charts', 40, 42)
  ctx.fillStyle = '#4B5563'
  ctx.font = '12px Helvetica, Arial, sans-serif'
  ;(meta.lines || []).forEach((line, index) => {
    ctx.fillText(String(line), 40, 66 + index * 16)
  })

  const donutX = 168
  const donutY = 278
  drawDonut(ctx, segments, Number(total || 0), donutX, donutY, 88, 32)
  ctx.fillStyle = '#111827'
  ctx.font = '700 18px Helvetica, Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(fitCanvasText(ctx, formatMoney(total, currencyCode), 150), donutX, donutY - 2)
  ctx.fillStyle = '#6B7280'
  ctx.font = '600 12px Helvetica, Arial, sans-serif'
  ctx.fillText('Total', donutX, donutY + 16)
  ctx.textAlign = 'left'

  ctx.fillStyle = '#111827'
  ctx.font = '700 14px Helvetica, Arial, sans-serif'
  ctx.fillText('Expense Breakdown', 320, 168)
  const nameMax = 250
  segments.forEach((seg, index) => {
    const y = 196 + index * 30
    ctx.fillStyle = resolveChartColor(seg.color, index)
    ctx.beginPath()
    ctx.arc(332, y - 4, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#374151'
    ctx.font = '13px Helvetica, Arial, sans-serif'
    ctx.fillText(fitCanvasText(ctx, seg.label || '', nameMax), 346, y)
    ctx.textAlign = 'right'
    ctx.fillText(`${Number(seg.pct || 0).toFixed(0)}%`, 680, y)
    ctx.fillStyle = '#111827'
    ctx.font = '700 13px Helvetica, Arial, sans-serif'
    ctx.fillText(formatMoney(seg.value, currencyCode), 860, y)
    ctx.textAlign = 'left'
  })

  const chartLeft = 48
  const chartRight = width - 48
  const chartWidth = chartRight - chartLeft
  ctx.fillStyle = '#111827'
  ctx.font = '700 14px Helvetica, Arial, sans-serif'
  ctx.fillText('Monthly Trend', chartLeft, trendTitleY)
  ctx.fillStyle = '#64748B'
  ctx.font = '12px Helvetica, Arial, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(String(currencyCode || 'USD').toUpperCase(), chartRight, trendTitleY)
  ctx.textAlign = 'left'

  ctx.strokeStyle = '#E5E7EB'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(chartLeft, chartBottom + 0.5)
  ctx.lineTo(chartRight, chartBottom + 0.5)
  ctx.stroke()

  const maxAmount = Math.max(...trend.map((row) => Number(row.amount || 0)), 1)
  const slot = trend.length ? chartWidth / trend.length : chartWidth
  const sampleMonth = fullTrendMonth(trend[0] || { label: 'Jul 2026' }) || 'Jul 2026'
  ctx.font = '11px Helvetica, Arial, sans-serif'
  const useShortMonth = trend.some((row) => ctx.measureText(fullTrendMonth(row)).width > slot - 10)
  const amountGap = 8
  const barColors = resolveTrendBarColors()
  const peakRow = trend.reduce((best, row) => (
    Number(row.amount || 0) > Number(best.amount || 0) ? row : best
  ), trend[0] || { amount: 0, monthIndex: -1 })
  const resolvedPeak = peakMonthIndex >= 0
    ? peakMonthIndex
    : (Number(peakRow.amount || 0) > 0 ? (peakRow.monthIndex ?? -1) : -1)

  trend.forEach((row, index) => {
    const amount = Number(row.amount || 0)
    const slotLeft = chartLeft + index * slot
    const center = slotLeft + slot / 2
    const barWidth = Math.min(36, Math.max(14, slot * 0.34))
    const plotHeight = chartBottom - chartTop - 18
    const barHeight = Math.max((amount / maxAmount) * plotHeight, amount > 0 ? 8 : 3)
    const active = isTrendBarActive(row, { selectedMonthIndex, peakMonthIndex: resolvedPeak })
    ctx.fillStyle = active && amount > 0 ? barColors.active : barColors.inactive
    fillRoundTopBar(ctx, center - barWidth / 2, chartBottom - barHeight, barWidth, barHeight)

    const fullAmount = compactTrendAmount(amount, currencyCode)
    const shortAmount = formatAmountLabel(amount)
    ctx.font = '700 11px Helvetica, Arial, sans-serif'
    let amountText = fullAmount
    if (ctx.measureText(amountText).width > slot - amountGap) amountText = shortAmount
    if (ctx.measureText(amountText).width > slot - amountGap) {
      ctx.font = '700 9px Helvetica, Arial, sans-serif'
    }
    ctx.fillStyle = '#111827'
    ctx.textAlign = 'center'
    ctx.fillText(amountText, center, chartBottom - barHeight - 8)

    const monthText = useShortMonth ? shortTrendMonth(row) : fullTrendMonth(row)
    ctx.fillStyle = '#64748B'
    ctx.font = '11px Helvetica, Arial, sans-serif'
    ctx.fillText(monthText, center, chartBottom + 20)
    ctx.textAlign = 'left'
  })

  if (useShortMonth && sampleMonth) {
    const year = sampleMonth.split(/\s+/).slice(1).join(' ')
    if (year) {
      ctx.fillStyle = '#64748B'
      ctx.font = '11px Helvetica, Arial, sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText(year, chartRight, chartBottom + 40)
      ctx.textAlign = 'left'
    }
  }

  return canvas
}

function formatAmountLabel(value) {
  const amount = Number(value || 0)
  if (!Number.isFinite(amount)) return '0.00'
  return amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('Could not create chart image'))
      else resolve(blob)
    }, 'image/png')
  })
}

export async function exportExpenseCharts({
  format = 'pdf',
  segments = [],
  trend = [],
  total = 0,
  currencyCode = 'USD',
  meta = {},
  selectedMonthIndex = -1,
  peakMonthIndex = -1,
} = {}) {
  if (!segments.length && !trend.length) {
    throw new Error('No expense chart data to export.')
  }
  const fileBase = meta.fileBase || 'expenses-charts'
  if (format === 'csv') {
    const { categoryRows, monthlyRows } = buildExpenseChartWorkbookRows({ segments, trend, total, meta })
    downloadCsv([...categoryRows, [], ...monthlyRows], `${fileBase}.csv`)
    return
  }
  if (format === 'xlsx') {
    const { categoryRows, monthlyRows } = buildExpenseChartWorkbookRows({ segments, trend, total, meta })
    await downloadXlsxSheets([
      { rows: categoryRows, sheetName: 'Breakdown' },
      { rows: monthlyRows, sheetName: 'Monthly Trend' },
    ], `${fileBase}.xlsx`)
    return
  }

  const canvas = renderExpenseChartsCanvas({
    segments,
    trend,
    total,
    currencyCode,
    meta,
    selectedMonthIndex,
    peakMonthIndex,
  })
  if (format === 'png') {
    downloadBlob(await canvasToBlob(canvas), `${fileBase}.png`)
    return
  }

  const { jsPDF } = await loadPdfTools()
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 24
  doc.addImage(canvas.toDataURL('image/png'), 'PNG', margin, margin, pageWidth - margin * 2, pageHeight - margin * 2)
  doc.save(`${fileBase}.pdf`)
}
