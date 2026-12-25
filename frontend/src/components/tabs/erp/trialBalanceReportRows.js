/** Treat tiny float noise as zero when filtering the Summary view. */
const TRIAL_BALANCE_AMOUNT_EPS = 1e-6

/**
 * Trial Balance "Summary" tab: only accounts with non-zero net balance (same rule as API when includeZero=false).
 */
export function trialBalanceRowsForView(reportView, rows) {
  const list = rows || []
  if (reportView !== 'summary') return list
  return list.filter((row) => {
    if (row?.unposted) return true
    const n = Math.abs(Number(row.net ?? 0))
    if (n > TRIAL_BALANCE_AMOUNT_EPS) return true
    return (
      Math.abs(Number(row.goldNet ?? 0)) > TRIAL_BALANCE_AMOUNT_EPS
      || Math.abs(Number(row.silverNet ?? 0)) > TRIAL_BALANCE_AMOUNT_EPS
      || Math.abs(Number(row.platinumNet ?? 0)) > TRIAL_BALANCE_AMOUNT_EPS
      || Math.abs(Number(row.alloyNet ?? 0)) > TRIAL_BALANCE_AMOUNT_EPS
    )
  })
}
