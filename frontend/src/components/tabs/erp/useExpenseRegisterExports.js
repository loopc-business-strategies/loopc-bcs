import { useCallback, useState } from 'react'
import erpAccountingAPI from '../../../api/erp-accounting'
import { expenseMonthLabel } from './expenseMonthFilterUtils'
import { buildExpensePdfMeta } from './expenseExportHelpers'
import { exportExpenseRegisterPdf } from './expensePrintExport'
import { exportExpenseRegisterExcel } from './expenseExcelExport'
import { cleanExpenseRegisterParams } from './useExpenseRegister'

export function useExpenseRegisterExports({
  token,
  year,
  month,
  startDate,
  endDate,
  categoryFilter,
  paymentFilter,
}) {
  const [exportBusy, setExportBusy] = useState('')

  const fetchRegister = useCallback(async (rangeStart, rangeEnd, limit = 'all') => {
    const res = await erpAccountingAPI.getExpenseRegister(token, cleanExpenseRegisterParams({
      startDate: rangeStart,
      endDate: rangeEnd,
      category: categoryFilter,
      paymentSource: paymentFilter,
      limit,
    }))
    return res
  }, [token, categoryFilter, paymentFilter])

  const loadReport = useCallback(async () => {
    const res = await fetchRegister(startDate, endDate)
    const items = res.items || []
    const total = Number(res.total || 0)

    if (items.length === 0) {
      window.alert('No expenses found for the selected filters.')
      return null
    }

    const summaryTotal = Number(res.summary?.totalAmount)
    const totalAmount = Number.isFinite(summaryTotal)
      ? summaryTotal
      : items.reduce((sum, row) => sum + Number(row.amount || 0), 0)
    const meta = buildExpensePdfMeta({
      year,
      monthIndex: month,
      filters: {
        paymentSource: paymentFilter,
        category: categoryFilter,
        startDate,
        endDate,
      },
      total,
      exportedCount: items.length,
      totalAmount,
    })

    return { items, meta, total }
  }, [
    year,
    month,
    startDate,
    endDate,
    paymentFilter,
    categoryFilter,
    fetchRegister,
  ])

  const downloadReport = useCallback(async (format) => {
    if (!token || exportBusy) return
    setExportBusy(format)
    try {
      const report = await loadReport()
      if (!report) return

      const exporter = format === 'excel' ? exportExpenseRegisterExcel : exportExpenseRegisterPdf
      await exporter({
        items: report.items,
        meta: report.meta,
        year,
        monthIndex: month,
      })

      if (report.total > report.items.length) {
        window.alert(`Exported ${report.items.length} of ${report.total} entries (API limit). Narrow filters for a complete export.`)
      }
    } catch (e) {
      const label = format === 'excel' ? 'Excel' : 'PDF'
      window.alert(e.response?.data?.message || e.message || `Failed to download expense report ${label}`)
    } finally {
      setExportBusy('')
    }
  }, [token, exportBusy, loadReport, year, month])

  const handleDownloadMonthlyReports = useCallback(() => downloadReport('pdf'), [downloadReport])
  const handleDownloadExcel = useCallback(() => downloadReport('excel'), [downloadReport])

  return {
    exportBusy,
    handleDownloadMonthlyReports,
    handleDownloadExcel,
    expenseMonthLabel: expenseMonthLabel(month),
  }
}
