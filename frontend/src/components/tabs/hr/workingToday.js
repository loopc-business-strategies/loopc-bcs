export const WORKING_TODAY_STATUSES = ['present', 'late', 'wfh']

/**
 * Derive the exact list of active employees working today from `/api/attendance/summary` rows.
 * Deduplicates by employeeId (or id) so the card count and modal list always match.
 */
export function getWorkingTodayEmployees(rows = []) {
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
    result.push({
      id: key,
      employeeId: key,
      employeeCode: row.employeeCode || '',
      name: row.name || '',
      department: row.department || '',
      phoneNumber: row.phoneNumber || '',
      joiningDate: row.joiningDate || null,
      status,
      checkIn: row.checkIn || '-',
      shift: row.shift || 'Shift 1',
    })
  }
  return result
}

/**
 * Filter working-today employees by search (name or employeeCode/ID), department, and status.
 */
export function filterWorkingTodayEmployees(list = [], { search = '', department = 'all', status = 'all' } = {}) {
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
