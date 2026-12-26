function statusLabel(status) {
  const value = String(status || 'todo').replace(/_/g, ' ')
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function startOfWeek(date) {
  const start = new Date(date)
  const day = (start.getDay() + 6) % 7
  start.setDate(start.getDate() - day)
  start.setHours(0, 0, 0, 0)
  return start
}

export function weeklyRecordCounts(tasks = [], now = new Date(), weekCount = 8) {
  const currentWeekStart = startOfWeek(now)
  const weeks = Array.from({ length: weekCount }, (_, index) => {
    const start = new Date(currentWeekStart)
    start.setDate(currentWeekStart.getDate() - (weekCount - 1 - index) * 7)
    const end = new Date(start)
    end.setDate(start.getDate() + 7)
    return {
      label: start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      start,
      end,
      count: 0,
    }
  })

  for (const task of tasks) {
    const stamp = new Date(task?.createdAt || task?.updatedAt || '').getTime()
    if (!Number.isFinite(stamp)) continue
    const week = weeks.find((item) => stamp >= item.start.getTime() && stamp < item.end.getTime())
    if (week) week.count += 1
  }

  return weeks.map(({ label, count }) => ({ label, count }))
}

export default function LoopcSoftwareOverview({
  cards = [],
  tasks = [],
  loading = false,
  onNavigate,
}) {
  const weeks = weeklyRecordCounts(tasks)
  const maxBar = Math.max(0, ...weeks.map((week) => week.count))
  const rows = tasks.slice(0, 6)

  return (
    <section className="loopc-software-overview" aria-label="LoopC software dashboard">
      <div className="loopc-software-kpis">
        {cards.slice(0, 4).map((card) => (
          <button
            key={card.id}
            type="button"
            className="loopc-software-kpi"
            onClick={() => card.onClick?.() || (card.tab && onNavigate?.(card.tab, card.options))}
          >
            <span>{card.title}</span>
            <strong>{loading ? '—' : card.value}</strong>
            <small>{card.hint}</small>
          </button>
        ))}
      </div>

      <div className="loopc-software-panel">
        <div className="loopc-software-panel-head">
          <h2>Records processed per week</h2>
          <span>Last 8 weeks</span>
        </div>
        <div className="loopc-software-bars" aria-hidden="true">
          {weeks.map((week) => (
            <span
              key={week.label}
              className={week.count ? '' : 'is-empty'}
              style={{ height: maxBar ? `${Math.max(8, (week.count / maxBar) * 100)}%` : '8%' }}
              title={`${week.label}: ${week.count}`}
            />
          ))}
        </div>
        <div className="loopc-software-week-labels">
          {weeks.map((week) => (
            <span key={week.label}>{week.label}</span>
          ))}
        </div>
      </div>

      <div className="loopc-software-panel">
        <table className="loopc-software-table">
          <thead>
            <tr>
              <th>Record</th>
              <th>Department</th>
              <th>Owner</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((task) => (
              <tr key={task._id || task.id}>
                <td>{task.title || 'Untitled'}</td>
                <td>{task.department || 'General'}</td>
                <td>{task.assignedTo || 'Unassigned'}</td>
                <td>{statusLabel(task.status)}</td>
              </tr>
            )) : (
              <tr>
                <td colSpan={4}>{loading ? 'Loading records…' : 'No tasks yet'}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
