import React from 'react'
import { EXPENSE_MONTH_OPTIONS, currentExpenseYear } from './expenseMonthFilterUtils'
import { fmtDollar } from './ExpenseChartsPanel'

export const EXPENSE_PAYMENT_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'bank', label: 'Bank' },
  { key: 'cash', label: 'Cash' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'other', label: 'Other' },
]

const smallControl = {
  border: '1px solid #E5E7EB',
  borderRadius: '0.45rem',
  background: '#FFFFFF',
  color: '#374151',
  fontSize: '0.72rem',
  fontWeight: '600',
  padding: '0 0.55rem',
  height: 30,
  boxSizing: 'border-box',
  lineHeight: 1,
}

const dateControl = {
  ...smallControl,
  width: 118,
  maxWidth: 118,
  minWidth: 118,
  padding: '0 0.35rem',
  flexShrink: 0,
}

const exportButtonStyle = {
  borderRadius: '0.4rem',
  padding: 0,
  width: 32,
  height: 30,
  boxSizing: 'border-box',
  cursor: 'pointer',
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#FFFFFF',
}

const pdfExportButtonStyle = {
  ...exportButtonStyle,
  border: '1px solid #FECACA',
}

const excelExportButtonStyle = {
  ...exportButtonStyle,
  border: '1px solid #A7F3D0',
}

function PdfDownloadIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path fill="#E11D2E" d="M7 1.5h12.4L26.5 8.6V28.4a2.1 2.1 0 0 1-2.1 2.1H7A2.1 2.1 0 0 1 4.9 28.4V3.6A2.1 2.1 0 0 1 7 1.5z" />
      <path fill="#FFB3B8" d="M19.4 1.5v5.7c0 .9.7 1.6 1.6 1.6h5.5L19.4 1.5z" />
      <text
        x="15.5"
        y="22.4"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Arial, Helvetica, sans-serif"
        fontSize="8"
        fontWeight="800"
      >
        PDF
      </text>
    </svg>
  )
}

function ExcelDownloadIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="10" y="2.5" width="18.5" height="24" rx="2.4" fill="#33C481" />
      <rect x="3.2" y="6.2" width="18.2" height="19.6" rx="2.4" fill="#107C41" />
      <path fill="#FFFFFF" d="M7.2 11.1h2.7l2.15 3.7 2.15-3.7h2.6l-3.35 5.05 3.55 5.4h-2.7l-2.25-3.75-2.25 3.75H6.9l3.55-5.4-3.25-5.05z" />
    </svg>
  )
}

function expensePaymentBadgeStyle(source) {
  const styles = {
    bank: { background: '#DBEAFE', color: '#1D4ED8' },
    cash: { background: '#DCFCE7', color: '#166534' },
    transfer: { background: '#EDE9FE', color: '#5B21B6' },
    other: { background: '#F3F4F6', color: '#4B5563' },
  }
  return styles[source] || styles.other
}

function formatExpenseDate(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

export default function ExpenseRegisterSection({
  items = [],
  total = 0,
  loading = false,
  error = '',
  paymentFilter = 'all',
  onPaymentFilterChange,
  categoryFilter = '',
  onCategoryFilterChange,
  categoryOptions = [],
  startDate = '',
  onStartDateChange,
  endDate = '',
  onEndDateChange,
  yearFilter = currentExpenseYear(),
  monthFilter = '',
  yearOptions = [currentExpenseYear()],
  onYearFilterChange,
  onMonthFilterChange,
  showMonthFilter = false,
  showExport = false,
  onDownloadMonthlyReports,
  onDownloadExcel,
  exportBusy = false,
  onOpenLedgerEntry,
  onAfterLedgerOpen,
  scrollMinHeight,
  scrollMaxHeight = '320px',
  fillHeight = false,
  style,
  baseCurrencyCode = 'USD',
}) {
  const scrollStyle = fillHeight
    ? { flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'auto' }
    : scrollMaxHeight && scrollMaxHeight !== 'none'
      ? {
        minHeight: scrollMinHeight || undefined,
        maxHeight: scrollMaxHeight,
        overflowY: 'auto',
        overflowX: 'auto',
      }
      : { overflowX: 'auto' }

  const handleLedgerOpen = (row) => {
    onOpenLedgerEntry?.(row)
    onAfterLedgerOpen?.()
  }

  return (
    <section style={{
      border: '1px solid #E5E7EB',
      borderRadius: '0.65rem',
      overflow: 'hidden',
      background: '#FFFFFF',
      ...(fillHeight ? { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 } : {}),
      ...style,
    }}>
      <div style={{
        padding: '0.4rem 0.55rem',
        borderBottom: '1px solid #E5E7EB',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.3rem',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          {EXPENSE_PAYMENT_FILTERS.map((chip) => {
            const active = paymentFilter === chip.key
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => onPaymentFilterChange?.(chip.key)}
                style={{
                  border: `1px solid ${active ? 'var(--purple)' : '#E5E7EB'}`,
                  background: active ? 'var(--brand-soft)' : '#FAFAFA',
                  color: active ? 'var(--purple)' : '#4B5563',
                  borderRadius: 999,
                  padding: '0.26rem 0.55rem',
                  fontSize: '0.72rem',
                  fontWeight: '700',
                  height: 30,
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {chip.label}
              </button>
            )
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', minWidth: 0 }}>
          {showMonthFilter && (
            <>
              <select
                value={yearFilter}
                onChange={(e) => onYearFilterChange?.(e.target.value)}
                style={{ ...smallControl, width: 72, minWidth: 72, flexShrink: 0 }}
                aria-label="Expense year"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>
              <select
                value={monthFilter}
                onChange={(e) => onMonthFilterChange?.(e.target.value)}
                style={{ ...smallControl, width: 108, minWidth: 108, flexShrink: 0 }}
                aria-label="Expense month"
              >
                {EXPENSE_MONTH_OPTIONS.map((opt) => (
                  <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </>
          )}
          {showExport && (
            <>
              <button
                type="button"
                onClick={onDownloadMonthlyReports}
                disabled={Boolean(exportBusy)}
                style={{ ...pdfExportButtonStyle, opacity: exportBusy ? 0.6 : 1 }}
                aria-label="Download expense report PDF"
                title="Download PDF"
              >
                {exportBusy === 'pdf' || exportBusy === true ? '…' : <PdfDownloadIcon />}
              </button>
              <button
                type="button"
                onClick={onDownloadExcel}
                disabled={Boolean(exportBusy)}
                style={{ ...excelExportButtonStyle, opacity: exportBusy ? 0.6 : 1 }}
                aria-label="Download expense report Excel"
                title="Download Excel"
              >
                {exportBusy === 'excel' ? '…' : <ExcelDownloadIcon />}
              </button>
            </>
          )}
          <select
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange?.(e.target.value)}
            style={{ ...smallControl, width: 136, minWidth: 136, maxWidth: 136, flexShrink: 0 }}
            aria-label="Expense category"
          >
            <option value="">All categories</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          <input
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={(e) => onStartDateChange?.(e.target.value)}
            style={dateControl}
            aria-label="Expense start date"
          />
          <span style={{ color: '#9CA3AF', fontSize: '0.72rem', flexShrink: 0 }}>to</span>
          <input
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => onEndDateChange?.(e.target.value)}
            style={dateControl}
            aria-label="Expense end date"
          />
          <span style={{ color: '#64748B', fontSize: '0.74rem', fontWeight: '700', marginLeft: 'auto', flexShrink: 0 }}>
            {loading ? 'Loading…' : `${Number(total || 0).toLocaleString()} entries`}
          </span>
        </div>
      </div>
      <div style={scrollStyle}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
          <thead>
            <tr style={{ background: '#F8FAFC', color: '#64748B' }}>
              {['Date', 'Category', 'Description', 'Amount', 'Type', 'Account route', 'Ledger', ''].map((head) => (
                <th key={head || 'action'} style={{ padding: '0.65rem 0.85rem', textAlign: head === 'Amount' ? 'right' : 'left', fontWeight: '800', whiteSpace: 'nowrap' }}>{head}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} style={{ padding: '1rem', textAlign: 'center', color: '#64748B' }}>Loading expense register…</td></tr>
            ) : error ? (
              <tr><td colSpan={8} style={{ padding: '1rem', textAlign: 'center', color: '#DC2626' }}>{error}</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={8} style={{ padding: '1rem', textAlign: 'center', color: '#9CA3AF' }}>No expenses found for the selected filters.</td></tr>
            ) : items.map((row) => {
              const badge = expensePaymentBadgeStyle(row.paymentSource)
              return (
                <tr key={row.id} style={{ borderTop: '1px solid #EEF2F7' }}>
                  <td style={{ padding: '0.65rem 0.85rem', color: '#111827', whiteSpace: 'nowrap' }}>{formatExpenseDate(row.date)}</td>
                  <td style={{ padding: '0.65rem 0.85rem', color: '#111827', fontWeight: '700' }}>{row.category}</td>
                  <td style={{ padding: '0.65rem 0.85rem', color: '#374151', maxWidth: 220 }}>{row.description}</td>
                  <td style={{ padding: '0.65rem 0.85rem', color: Number(row.amount || 0) < 0 ? '#DC2626' : '#111827', fontWeight: '900', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {Number(row.amount || 0) < 0
                      ? `(${fmtDollar(Math.abs(Number(row.amount || 0)), baseCurrencyCode)})`
                      : fmtDollar(row.amount, baseCurrencyCode)}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem' }}>
                    <span style={{ ...badge, display: 'inline-block', borderRadius: 4, padding: '2px 8px', fontSize: '0.68rem', fontWeight: '800' }}>
                      {row.paymentMethod || 'Other'}
                    </span>
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', color: 'var(--brand-dark, var(--brand-primary))', minWidth: 200, maxWidth: 280 }}>
                    <div style={{ fontSize: '0.74rem', lineHeight: 1.35 }}>{row.paymentRoute || `${row.fundingAccount || '—'} → ${row.expenseAccount || '—'}`}</div>
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', color: '#374151', whiteSpace: 'nowrap' }}>
                    <div style={{ fontSize: '0.7rem', fontWeight: '700', textTransform: 'capitalize' }}>{row.referenceType || 'journal'}</div>
                    {row.ledgerRef ? <div style={{ fontSize: '0.68rem', color: '#64748B', marginTop: 2 }}>{row.ledgerRef}</div> : null}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', whiteSpace: 'nowrap' }}>
                    {onOpenLedgerEntry ? (
                      <button
                        type="button"
                        onClick={() => handleLedgerOpen(row)}
                        style={{ border: '1px solid var(--brand-border)', background: 'var(--brand-soft)', color: 'var(--purple)', borderRadius: '0.4rem', padding: '0.28rem 0.55rem', fontSize: '0.68rem', fontWeight: '800', cursor: 'pointer' }}
                      >
                        Open in Ledger
                      </button>
                    ) : null}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
