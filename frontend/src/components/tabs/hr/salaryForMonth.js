/**
 * Salary and rebate in force for a payroll month (YYYY-MM).
 * Months before the first history entry use that first entry, never the latest salary.
 */
export function resolveSalaryForMonthKey(emp, monthKey) {
  const history = (Array.isArray(emp?.salaryHistory) ? emp.salaryHistory : [])
    .filter((entry) => String(entry?.effectiveMonth || '').trim())
    .map((entry) => ({
      effectiveMonth: String(entry.effectiveMonth).trim(),
      salaryAgreed: entry.salaryAgreed ?? null,
      rebate: entry.rebate ?? null,
    }))
    .sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth))

  if (history.length) {
    let matched = history[0]
    if (monthKey) {
      for (const entry of history) {
        if (entry.effectiveMonth <= monthKey) matched = entry
      }
    }
    return { salaryAgreed: matched.salaryAgreed, rebate: matched.rebate }
  }
  return {
    salaryAgreed: emp?.salaryAgreed ?? null,
    rebate: emp?.rebate ?? null,
  }
}
