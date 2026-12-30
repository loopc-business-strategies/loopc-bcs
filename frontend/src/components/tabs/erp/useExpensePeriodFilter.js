import { useCallback, useEffect, useState } from 'react'
import {
  currentExpenseMonthIndex,
  currentExpenseYear,
  expenseMonthDateRange,
  orderExpenseDateRange,
} from './expenseMonthFilterUtils'

/**
 * Shared year/month filter with synced register date range.
 */
export function useExpensePeriodFilter({
  defaultYear = currentExpenseYear(),
  defaultMonth = 'current',
} = {}) {
  const initialMonth = defaultMonth === 'current' ? currentExpenseMonthIndex() : String(defaultMonth ?? '')
  const initialRange = expenseMonthDateRange(defaultYear, initialMonth)

  const [year, setYearState] = useState(String(defaultYear))
  const [month, setMonthState] = useState(initialMonth)
  const [startDate, setStartDate] = useState(initialRange.startDate)
  const [endDate, setEndDate] = useState(initialRange.endDate)

  useEffect(() => {
    const range = expenseMonthDateRange(year, month)
    setStartDate(range.startDate)
    setEndDate(range.endDate)
  }, [year, month])

  const setYear = useCallback((nextYear) => {
    setYearState(String(nextYear))
  }, [])

  const setMonth = useCallback((nextMonth) => {
    setMonthState(nextMonth === '' ? '' : String(nextMonth))
  }, [])

  const setRegisterStartDate = useCallback((nextStart) => {
    setStartDate((currentStart) => {
      const range = orderExpenseDateRange(nextStart, endDate, 'start')
      return range.startDate || currentStart
    })
    setEndDate((currentEnd) => orderExpenseDateRange(nextStart, currentEnd, 'start').endDate || currentEnd)
  }, [endDate])

  const setRegisterEndDate = useCallback((nextEnd) => {
    setEndDate((currentEnd) => {
      const range = orderExpenseDateRange(startDate, nextEnd, 'end')
      return range.endDate || currentEnd
    })
    setStartDate((currentStart) => orderExpenseDateRange(currentStart, nextEnd, 'end').startDate || currentStart)
  }, [startDate])

  return {
    year,
    month,
    startDate,
    endDate,
    setYear,
    setMonth,
    setStartDate: setRegisterStartDate,
    setEndDate: setRegisterEndDate,
  }
}
