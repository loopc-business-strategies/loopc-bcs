import { useMemo, useState } from 'react'
import { filterWorkingTodayEmployees } from './workingToday'

const STATUS_BADGE = {
  present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  late: 'bg-amber-50 text-amber-700 border-amber-200',
  wfh: 'bg-sky-50 text-sky-700 border-sky-200',
}

const STATUS_LABEL = {
  present: 'Present',
  late: 'Late',
  wfh: 'WFH',
}

function formatDate(value) {
  if (!value) return '—'
  const raw = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toISOString().slice(0, 10)
}

export default function WorkingTodayModal({
  open,
  date,
  employees = [],
  loading = false,
  canEdit = true,
  onClose,
  onViewProfile,
  onEditEmployee,
}) {
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('all')
  const [status, setStatus] = useState('all')

  const departments = useMemo(() => {
    const set = new Set()
    for (const emp of employees) {
      const d = String(emp.department || '').trim()
      if (d) set.add(d)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [employees])

  const filtered = useMemo(
    () => filterWorkingTodayEmployees(employees, { search, department, status }),
    [employees, search, department, status],
  )

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="working-today-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 id="working-today-modal-title" className="text-base font-bold text-slate-900">
                Employees Working Today
              </h2>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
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
            Back to Dashboard
          </button>
        </div>

        {/* Search & Filters */}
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
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by attendance status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-slate-400 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="wfh">WFH</option>
          </select>
          {(search || department !== 'all' || status !== 'all') && (
            <button
              type="button"
              onClick={() => { setSearch(''); setDepartment('all'); setStatus('all') }}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60"
            >
              Clear
            </button>
          )}
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-sm text-slate-500">
              Loading today&apos;s attendance...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              {employees.length === 0
                ? 'No employees are marked present for today yet.'
                : 'No working employees match your search or filter.'}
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
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((emp) => {
                  const badge = STATUS_BADGE[emp.status] || 'bg-slate-100 text-slate-700 border-slate-200'
                  const label = STATUS_LABEL[emp.status] || emp.status
                  return (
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
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge}`}>
                          {label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewProfile?.(emp.employeeId)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            View Profile
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onEditEmployee?.(emp)}
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Edit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-500">
          <span>
            Showing {filtered.length} of {employees.length} working today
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
