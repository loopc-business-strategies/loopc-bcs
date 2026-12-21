import { useEffect, useMemo, useState } from 'react'
import { filterAttendanceStatusEmployees } from './attendanceStatusLists'

const STATUS_CONFIG = {
  present: {
    title: 'Present Employees',
    label: 'Present',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    empty: 'No employees are marked Present for this date.',
  },
  absent: {
    title: 'Absent Employees',
    label: 'Absent',
    badge: 'bg-red-50 text-red-700 border-red-200',
    empty: 'No employees are marked Absent for this date.',
  },
  leave: {
    title: 'Employees On Leave',
    label: 'On Leave',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    empty: 'No employees are marked On Leave for this date.',
  },
  late: {
    title: 'Late Employees',
    label: 'Late',
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    empty: 'No employees are marked Late for this date.',
  },
}

function formatDate(value) {
  if (!value) return '—'
  const raw = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toISOString().slice(0, 10)
}

export default function AttendanceStatusModal({
  status,
  date = '',
  employees = [],
  onClose,
  onViewProfile,
}) {
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('all')

  useEffect(() => {
    setSearch('')
    setDepartment('all')
  }, [status, date])

  const departments = useMemo(() => {
    const set = new Set()
    for (const emp of employees) {
      const d = String(emp.department || '').trim()
      if (d) set.add(d)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [employees])

  const filtered = useMemo(
    () => filterAttendanceStatusEmployees(employees, { search, department }),
    [employees, search, department],
  )

  if (!status) return null

  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.absent

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="attendance-status-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 id="attendance-status-modal-title" className="text-base font-bold text-slate-900">
                {cfg.title}
              </h2>
              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${cfg.badge}`}>
                {employees.length}
              </span>
            </div>
            {date && (
              <p className="mt-0.5 text-xs text-slate-500">
                Attendance date: {date}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to Attendance
          </button>
        </div>

        {/* Search & Department Filter */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by employee name or ID..."
            className="min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            aria-label="Filter by department"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-slate-400 focus:outline-none"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          {(search || department !== 'all') && (
            <button
              type="button"
              onClick={() => { setSearch(''); setDepartment('all') }}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60"
            >
              Clear
            </button>
          )}
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              {employees.length === 0 ? cfg.empty : 'No employees match your search or filter.'}
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Employee Name</th>
                  <th className="px-4 py-2.5">Employee ID</th>
                  <th className="px-4 py-2.5">Department</th>
                  <th className="px-4 py-2.5">Phone Number</th>
                  <th className="px-4 py-2.5">Joining Date</th>
                  <th className="px-4 py-2.5">Attendance Status</th>
                  <th className="px-4 py-2.5">Check-in</th>
                  <th className="px-4 py-2.5">Check-out</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      <button
                        type="button"
                        onClick={() => onViewProfile?.(emp.employeeId)}
                        className="text-left hover:underline"
                      >
                        {emp.name || '—'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                      {emp.employeeCode || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {emp.department || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {emp.phoneNumber || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {formatDate(emp.joiningDate)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.badge}`}>
                        {cfg.label}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                      {emp.checkIn || '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                      {emp.checkOut || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onViewProfile?.(emp.employeeId)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        View Profile
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-500">
          <span>
            Showing {filtered.length} of {employees.length} employees
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
