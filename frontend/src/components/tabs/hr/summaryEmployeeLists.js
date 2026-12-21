export const WORKING_TODAY_STATUSES = ['present', 'late', 'wfh']

/**
 * Single source of truth for payroll rebate classification, matching `sumPayrollTotals` in HRTab.jsx.
 */
export function hasPayrollRebate(row) {
  const rebateN = Number(row?.rebate)
  return Number.isFinite(rebateN) && rebateN > 0
}

/**
 * Derive the exact list of active employees working today from `/api/attendance/summary` rows.
 * Deduplicates by employeeId and enriches with salary/card fields from the already-loaded employees map.
 */
export function getWorkingTodayEmployees(rows = [], employeeById = new Map()) {
  if (!Array.isArray(rows)) return []
  const seen = new Set()
  const result = []
  for (const row of rows) {
    if (!row || row.isDeleted === true) continue
    const status = String(row.status || '').trim().toLowerCase()
    if (!WORKING_TODAY_STATUSES.includes(status)) continue
    const empId = row.employeeId || row.id
    if (!empId) continue
    const key = String(empId)
    if (seen.has(key)) continue
    seen.add(key)
    const full = employeeById instanceof Map ? employeeById.get(key) : null
    result.push({
      id: key,
      employeeId: key,
      employeeCode: row.employeeCode || full?.employeeCode || '',
      name: row.name || full?.name || '',
      department: row.department || full?.department || '',
      phoneNumber: row.phoneNumber || full?.phoneNumber || '',
      joiningDate: row.joiningDate || full?.joiningDate || null,
      salaryAgreed: full?.salaryAgreed ?? null,
      salaryCardNumber: full?.salaryCardNumber || '',
      attendanceStatus: status,
      rebate: null,
      rebateCollected: false,
      status,
    })
  }
  return result
}

/**
 * Partition active payroll rows for the selected month into `withRebate` and `withoutRebate`,
 * deduplicated by employeeId so counts always match `payrollTotals.employeesWithRebate` and `employeesWithoutRebate`.
 */
export function partitionRebateEmployees(activePayrollRows = []) {
  const withRebate = []
  const withoutRebate = []
  if (!Array.isArray(activePayrollRows)) return { withRebate, withoutRebate }

  const seen = new Set()
  for (const row of activePayrollRows) {
    if (!row || row.upcoming) continue
    const emp = row.emp || {}
    if (emp.isDeleted === true) continue
    const rawId = emp._id || row.id || row.employeeId
    if (!rawId) continue
    const key = String(rawId)
    if (seen.has(key)) continue
    seen.add(key)

    const hasReb = hasPayrollRebate(row)
    const item = {
      id: key,
      employeeId: key,
      employeeCode: row.employeeCode || emp.employeeCode || '',
      name: row.name || emp.name || '',
      department: row.department || emp.department || '',
      phoneNumber: row.phoneNumber || emp.phoneNumber || '',
      joiningDate: emp.joiningDate || row.joiningDate || null,
      salaryAgreed: row.salaryAgreed ?? null,
      salaryCardNumber: row.salaryCardNumber || emp.salaryCardNumber || '',
      attendanceStatus: null,
      rebate: hasReb ? Number(row.rebate) : 0,
      rebateCollected: Boolean(row.rebateCollected),
      status: hasReb ? (row.rebateCollected ? 'collected' : 'pending') : 'none',
    }

    if (hasReb) {
      withRebate.push(item)
    } else {
      withoutRebate.push(item)
    }
  }

  return { withRebate, withoutRebate }
}

/**
 * Filter any summary employee list by search (name, employeeCode, or employeeId), department, and status.
 */
export function filterSummaryEmployees(list = [], { search = '', department = 'all', status = 'all' } = {}) {
  const q = String(search || '').trim().toLowerCase()
  const dept = String(department || 'all').trim().toLowerCase()
  const st = String(status || 'all').trim().toLowerCase()

  return list.filter((emp) => {
    if (dept !== 'all' && String(emp.department || '').trim().toLowerCase() !== dept) {
      return false
    }
    if (st !== 'all' && String(emp.status || '').trim().toLowerCase() !== st) {
      return false
    }
    if (q) {
      const nameMatch = String(emp.name || '').toLowerCase().includes(q)
      const codeMatch = String(emp.employeeCode || '').toLowerCase().includes(q)
      const idMatch = String(emp.employeeId || '').toLowerCase().includes(q)
      if (!nameMatch && !codeMatch && !idMatch) return false
    }
    return true
  })
}
