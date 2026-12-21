/**
 * READ-ONLY audit: did salary/rebate edits change how earlier payroll months display?
 *
 * Rebuilds each employee's salary + rebate timeline from HR activity log entries
 * (AuditLog: module 'hr', resource 'Employee', changes.salaryAgreed / changes.rebate),
 * then compares the value that was in force for each month with what HR → Employee List
 * shows today (salaryHistory if present, otherwise the single current salaryAgreed / rebate).
 *
 * Safety: raw driver find() only. autoIndex / autoCreate are off, so nothing is written.
 *
 * Usage:
 *   node backend/scripts/audit/mg-salary-history-audit.js
 *   node backend/scripts/audit/mg-salary-history-audit.js --tenant=mg --to=2026-12
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') })
require('../../utils/configureAtlasDns')

const fs = require('fs')
const path = require('path')
const mongoose = require('mongoose')
const { getTenantUri } = require('../../config/tenants')
const { redactMongoUri } = require('../../utils/migrationSafety')

function readArg(name) {
  const prefix = `${name}=`
  const hit = process.argv.find((a) => a.startsWith(prefix))
  return hit ? hit.slice(prefix.length) : ''
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

function monthKeyOf(value) {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function nextMonth(key) {
  const [y, m] = key.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

function monthRange(from, to) {
  const out = []
  if (!from || !to || from > to) return out
  let cur = from
  while (cur <= to && out.length < 240) {
    out.push(cur)
    cur = nextMonth(cur)
  }
  return out
}

function toNum(v) {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function round2(v) {
  return Math.round(Number(v) * 100) / 100
}

/** Same 12% / 12% rule as HRTab computeTaxBreakdown, applied to a full month. */
function fullMonthTax(salary) {
  if (salary === null) return { personalTax: null, socialTax: null, netPayable: null }
  const personalTax = round2(salary * 0.12)
  const socialTax = round2(salary * 0.12)
  return { personalTax, socialTax, netPayable: round2(salary - personalTax) }
}

/** Same resolution as HRTab resolveSalaryForMonthKey. */
function displayedFor(emp, monthKey) {
  const history = Array.isArray(emp.salaryHistory) ? emp.salaryHistory : []
  let matched = null
  for (const entry of history) {
    const m = String(entry?.effectiveMonth || '').trim()
    if (m && m <= monthKey && (!matched || m >= matched.m)) {
      matched = { m, salaryAgreed: toNum(entry.salaryAgreed), rebate: toNum(entry.rebate) }
    }
  }
  if (matched) return { salaryAgreed: matched.salaryAgreed, rebate: matched.rebate, source: 'salaryHistory' }
  return { salaryAgreed: toNum(emp.salaryAgreed), rebate: toNum(emp.rebate), source: 'current' }
}

function isPaidMonth(emp, monthKey) {
  const paid = new Set((emp.salaryPaidMonths || []).map(String))
  for (const p of emp.salaryPayments || []) {
    if (p?.month && String(p.status || '').toLowerCase() === 'paid') paid.add(String(p.month))
  }
  return paid.has(monthKey)
}

/**
 * Field change events from audit rows. Update rows store { from, to };
 * create / reactivate rows store a plain snapshot value.
 */
function fieldEvents(logs, field) {
  const events = []
  for (const log of logs) {
    const changes = log.changes
    if (!changes || typeof changes !== 'object' || !(field in changes)) continue
    const raw = changes[field]
    const isDiff = raw && typeof raw === 'object' && ('from' in raw || 'to' in raw)
    events.push({
      at: new Date(log.createdAt),
      month: monthKeyOf(log.createdAt),
      action: log.action,
      actor: log.actorName || '',
      from: isDiff ? toNum(raw.from) : null,
      to: isDiff ? toNum(raw.to) : toNum(raw),
      kind: isDiff ? 'change' : 'snapshot',
    })
  }
  return events.sort((a, b) => a.at - b.at)
}

/** Value in force for a month: last event in or before that month; before the first event use its "from". */
function trueValueFor(events, monthKey, fallback) {
  if (!events.length) return { value: fallback, basis: 'no-log' }
  let last = null
  for (const ev of events) {
    if (ev.month <= monthKey) last = ev
  }
  if (last) return { value: last.to, basis: `log ${last.month}` }
  const first = events[0]
  if (first.kind === 'change') return { value: first.from, basis: `before ${first.month}` }
  return { value: first.to, basis: `snapshot ${first.month}` }
}

function sameMoney(a, b) {
  if (a === null && b === null) return true
  if (a === null || b === null) return false
  return Math.abs(a - b) < 0.005
}

async function auditTenant(tenant, toMonth) {
  const uri = getTenantUri(tenant)
  if (!uri) throw new Error(`No Mongo URI configured for tenant "${tenant}"`)
  console.log(`[${tenant}] connecting ${redactMongoUri(uri)} (read-only usage)`)

  const conn = await mongoose
    .createConnection(uri, { autoIndex: false, autoCreate: false, readPreference: 'secondaryPreferred' })
    .asPromise()

  try {
    const employees = await conn.db.collection('employees').find(
      {},
      {
        projection: {
          name: 1, employeeCode: 1, idNumber: 1, status: 1, isDeleted: 1, joiningDate: 1,
          createdAt: 1, updatedAt: 1, salaryAgreed: 1, rebate: 1, salaryHistory: 1,
          salaryPaidMonths: 1, salaryPayments: 1, lastIncrement: 1,
        },
      },
    ).toArray()

    const ids = employees.map((e) => e._id)
    const logs = await conn.db.collection('auditlogs').find(
      { resource: 'Employee', resourceId: { $in: ids } },
      { projection: { resourceId: 1, action: 1, actorName: 1, changes: 1, createdAt: 1 } },
    ).sort({ createdAt: 1 }).toArray()

    const logsByEmp = new Map()
    for (const log of logs) {
      const key = String(log.resourceId)
      if (!logsByEmp.has(key)) logsByEmp.set(key, [])
      logsByEmp.get(key).push(log)
    }

    const results = []
    for (const emp of employees) {
      const empLogs = logsByEmp.get(String(emp._id)) || []
      const salaryEvents = fieldEvents(empLogs, 'salaryAgreed')
      const rebateEvents = fieldEvents(empLogs, 'rebate')
      const salaryChanges = salaryEvents.filter((e) => e.kind === 'change')
      const rebateChanges = rebateEvents.filter((e) => e.kind === 'change')

      const startMonth = monthKeyOf(emp.joiningDate) || monthKeyOf(emp.createdAt) || toMonth
      const months = monthRange(startMonth, toMonth)

      const affectedMonths = []
      for (const m of months) {
        const shown = displayedFor(emp, m)
        const trueSalary = trueValueFor(salaryEvents, m, toNum(emp.salaryAgreed))
        const trueRebate = trueValueFor(rebateEvents, m, toNum(emp.rebate))
        const salaryOk = sameMoney(trueSalary.value, shown.salaryAgreed)
        const rebateOk = sameMoney(trueRebate.value, shown.rebate)
        if (salaryOk && rebateOk) continue
        const tTrue = fullMonthTax(trueSalary.value)
        const tShown = fullMonthTax(shown.salaryAgreed)
        affectedMonths.push({
          month: m,
          paid: isPaidMonth(emp, m),
          displaySource: shown.source,
          salary: { true: trueSalary.value, displayed: shown.salaryAgreed, basis: trueSalary.basis },
          rebate: { true: trueRebate.value, displayed: shown.rebate, basis: trueRebate.basis },
          fullMonth: {
            personalTax: { true: tTrue.personalTax, displayed: tShown.personalTax },
            socialTax: { true: tTrue.socialTax, displayed: tShown.socialTax },
            netPayable: { true: tTrue.netPayable, displayed: tShown.netPayable },
          },
        })
      }

      const hasCreateLog = empLogs.some((l) => l.action === 'create')
      let status = 'correct'
      if (affectedMonths.length) status = 'affected'
      else if (!empLogs.length) status = 'cannot-verify'

      results.push({
        id: String(emp._id),
        employeeCode: emp.employeeCode || '',
        name: emp.name || '',
        archived: Boolean(emp.isDeleted),
        employmentStatus: emp.status || '',
        joiningMonth: monthKeyOf(emp.joiningDate),
        monthsChecked: months.length,
        currentSalary: toNum(emp.salaryAgreed),
        currentRebate: toNum(emp.rebate),
        hasSalaryHistory: Array.isArray(emp.salaryHistory) && emp.salaryHistory.length > 0,
        auditRows: empLogs.length,
        hasCreateLog,
        salaryChanges: salaryChanges.map((e) => ({ at: e.at.toISOString(), month: e.month, from: e.from, to: e.to, by: e.actor })),
        rebateChanges: rebateChanges.map((e) => ({ at: e.at.toISOString(), month: e.month, from: e.from, to: e.to, by: e.actor })),
        status,
        affectedMonths,
      })
    }

    results.sort((a, b) => String(a.employeeCode).localeCompare(String(b.employeeCode), undefined, { numeric: true }))
    return { tenant, toMonth, employees: results, auditRowsRead: logs.length }
  } finally {
    await conn.close().catch(() => {})
  }
}

function fmt(v) {
  return v === null || v === undefined ? '—' : Number(v).toLocaleString('en-US')
}

function buildSummary(report) {
  const rows = report.employees
  const affected = rows.filter((r) => r.status === 'affected')
  const correct = rows.filter((r) => r.status === 'correct')
  const unverified = rows.filter((r) => r.status === 'cannot-verify')
  const lines = []
  lines.push(`MG salary history audit — tenant ${report.tenant}, months through ${report.toMonth}`)
  lines.push(`Generated ${new Date().toISOString()} (read-only)`)
  lines.push('')
  lines.push(`Employees checked: ${rows.length} (active ${rows.filter((r) => !r.archived).length}, archived ${rows.filter((r) => r.archived).length})`)
  lines.push(`Correct (no month differs): ${correct.length}`)
  lines.push(`Affected (at least one month shows a different salary/rebate than was in force): ${affected.length}`)
  lines.push(`Cannot verify (no HR activity log rows): ${unverified.length}`)
  lines.push(`Employees with any logged salary change: ${rows.filter((r) => r.salaryChanges.length).length}`)
  lines.push(`Employees with any logged rebate change: ${rows.filter((r) => r.rebateChanges.length).length}`)
  lines.push(`Audit log rows read: ${report.auditRowsRead}`)
  lines.push('')
  lines.push('AFFECTED EMPLOYEES')
  for (const r of affected) {
    const paidCount = r.affectedMonths.filter((m) => m.paid).length
    lines.push(`- ${r.employeeCode || '(no code)'} ${r.name}${r.archived ? ' [archived]' : ''}: ${r.affectedMonths.length} month(s), ${paidCount} already marked paid`)
    for (const c of r.salaryChanges) lines.push(`    salary change ${c.at.slice(0, 10)}: ${fmt(c.from)} -> ${fmt(c.to)} (${c.by})`)
    for (const c of r.rebateChanges) lines.push(`    rebate change ${c.at.slice(0, 10)}: ${fmt(c.from)} -> ${fmt(c.to)} (${c.by})`)
    for (const m of r.affectedMonths) {
      const parts = []
      if (!sameMoney(m.salary.true, m.salary.displayed)) parts.push(`salary true ${fmt(m.salary.true)} shown ${fmt(m.salary.displayed)}`)
      if (!sameMoney(m.rebate.true, m.rebate.displayed)) parts.push(`rebate true ${fmt(m.rebate.true)} shown ${fmt(m.rebate.displayed)}`)
      lines.push(`    ${m.month}${m.paid ? ' [PAID]' : ''}: ${parts.join('; ')}`)
    }
  }
  lines.push('')
  lines.push('CANNOT VERIFY (no activity log; values assumed unchanged)')
  for (const r of unverified) lines.push(`- ${r.employeeCode || '(no code)'} ${r.name}${r.archived ? ' [archived]' : ''}`)
  return lines.join('\n')
}

async function main() {
  const tenant = String(readArg('--tenant') || 'mg').trim().toLowerCase()
  const toMonthArg = String(readArg('--to') || '').trim()
  const toMonth = MONTH_RE.test(toMonthArg) ? toMonthArg : monthKeyOf(new Date())

  const report = await auditTenant(tenant, toMonth)
  const summary = buildSummary(report)

  const outDir = path.join(__dirname, '../output')
  fs.mkdirSync(outDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const jsonPath = path.join(outDir, `mg-salary-audit-${stamp}.json`)
  const txtPath = path.join(outDir, `mg-salary-audit-${stamp}.txt`)
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2))
  fs.writeFileSync(txtPath, summary)

  console.log(summary)
  console.log('')
  console.log(`JSON: ${jsonPath}`)
  console.log(`Summary: ${txtPath}`)
  await mongoose.disconnect().catch(() => {})
}

main().catch(async (err) => {
  console.error(err.message || err)
  try { await mongoose.disconnect() } catch { /* ignore */ }
  process.exit(1)
})
