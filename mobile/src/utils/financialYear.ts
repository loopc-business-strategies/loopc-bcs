import { getSecureItem, setSecureItem } from '@/src/utils/secureStorage'

const MIN_YEAR = 2000
const MAX_YEAR = 2100
const STORAGE_KEY = 'erp.financialYear'

let activeFinancialYear = new Date().getFullYear()

export function currentFinancialYear() {
  return new Date().getFullYear()
}

export function parseFinancialYear(value: unknown) {
  const year = Number(value)
  if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) return null
  return year
}

export function getFinancialYear() {
  return activeFinancialYear
}

export function listSelectableFinancialYears() {
  const current = currentFinancialYear()
  const years: number[] = []
  for (let year = current + 1; year >= current - 8; year -= 1) years.push(year)
  return years
}

export async function loadStoredFinancialYear() {
  const stored = parseFinancialYear(await getSecureItem(STORAGE_KEY))
  activeFinancialYear = stored || currentFinancialYear()
  return activeFinancialYear
}

export async function saveFinancialYear(year: unknown) {
  activeFinancialYear = parseFinancialYear(year) || currentFinancialYear()
  await setSecureItem(STORAGE_KEY, String(activeFinancialYear))
  return activeFinancialYear
}
