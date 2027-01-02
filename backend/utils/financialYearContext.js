function parseFinancialYear(value) {
  const year = Number(value)
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null
  return year
}

function readRequestFinancialYear(req) {
  return parseFinancialYear(
    req?.headers?.['x-financial-year']
    || req?.query?.financialYear
    || req?.query?.year,
  )
}

function financialYearBounds(year) {
  const y = parseFinancialYear(year)
  if (!y) return null
  return {
    startDate: new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0)),
    endDate: new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999)),
  }
}

module.exports = {
  parseFinancialYear,
  readRequestFinancialYear,
  financialYearBounds,
}
