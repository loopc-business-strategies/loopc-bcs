/**
 * Derive the exact list of employees matching a given attendance status (`present`, `absent`, `leave`, `late`)
 * from AttendanceLogPanel's `visibleEmployees` and `rows` map (keyed by `emp._id`).
 * Uses the exact same lookup as `counts` in AttendanceLogPanel.jsx and deduplicates by `emp._id`.
 */
export function getAttendanceStatusEmployees(visibleEmployees = [], rowsById = {}, targetStatus = '') {
  if (!Array.isArray(visibleEmployees) || !targetStatus) return []
  const want = String(targetStatus).trim().toLowerCase()
  const seen = new Set()
  const result = []

  for (const emp of visibleEmployees) {
    if (!emp || emp.isDeleted === true || !emp._id) continue
    const id = String(emp._id)
    if (seen.has(id)) continue
    seen.add(id)

    const row = rowsById?.[id] || rowsById?.[emp._id] || { status: 'absent', checkIn: '', checkOut: '' }
    const status = String(row.status || 'absent').trim().toLowerCase()
    if (status !== want) continue

    result.push({
      id,
      employeeId: id,
      employeeCode: emp.employeeCode || '',
      name: emp.name || '',
      department: emp.department || '',
      phoneNumber: emp.phoneNumber || '',
      joiningDate: emp.joiningDate || null,
      status,
      checkIn: row.checkIn || '',
      checkOut: row.checkOut || '',
    })
  }

  return result
}

/**
 * Filter an attendance-status employee list by search (name, employeeCode, or employeeId) and department.
 */
export function filterAttendanceStatusEmployees(list = [], { search = '', department = 'all' } = {}) {
  const q = String(search || '').trim().toLowerCase()
  const dept = String(department || 'all').trim().toLowerCase()

  return list.filter((emp) => {
    if (dept !== 'all' && String(emp.department || '').trim().toLowerCase() !== dept) {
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
