const MIN_YEAR = 2000
const MAX_YEAR = 2100

export function currentFinancialYear() {
  return new Date().getFullYear()
}

export function parseFinancialYear(value) {
  const year = Number(value)
  if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) return null
  return year
}

export function financialYearStorageKey(tenant) {
  const key = String(tenant || '').trim().toLowerCase()
  return key ? `erp.financialYear.${key}` : 'erp.financialYear'
}

export function readStoredFinancialYear(tenant) {
  try {
    return parseFinancialYear(localStorage.getItem(financialYearStorageKey(tenant))) || currentFinancialYear()
  } catch {
    return currentFinancialYear()
  }
}

export function writeStoredFinancialYear(tenant, year) {
  const parsed = parseFinancialYear(year) || currentFinancialYear()
  try {
    localStorage.setItem(financialYearStorageKey(tenant), String(parsed))
  } catch {
    /* ignore quota / private mode */
  }
  return parsed
}

export function listSelectableFinancialYears() {
  const current = currentFinancialYear()
  const years = []
  for (let year = current + 1; year >= current - 8; year -= 1) years.push(year)
  return years
}

export function applyFinancialYearHeader(axiosLike, year) {
  const parsed = parseFinancialYear(year) || currentFinancialYear()
  if (axiosLike?.defaults?.headers?.common) {
    axiosLike.defaults.headers.common['x-financial-year'] = String(parsed)
  }
  return parsed
}
