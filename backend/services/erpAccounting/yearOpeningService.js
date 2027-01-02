const AccountYearOpening = require('../../models/AccountYearOpening')
const ChartOfAccount = require('../../models/ChartOfAccount')
const Ledger = require('../../models/Ledger')
const { financialYearBounds, parseFinancialYear, readRequestFinancialYear } = require('../../utils/financialYearContext')

const RETAINED_EARNINGS_CODE = '3100'

function toMoney(value) {
  const n = Number(value || 0)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 100) / 100
}

function ledgerAmount(entry) {
  return Number(entry?.amount || 0) * Number(entry?.exchangeRate || 1)
}

async function loadOpeningMap(financialYear) {
  const year = parseFinancialYear(financialYear)
  if (!year) return new Map()
  const rows = await AccountYearOpening.find({ financialYear: year })
    .select('accountId openingBalance')
    .lean()
  return new Map(rows.map((row) => [String(row.accountId), Number(row.openingBalance || 0)]))
}

async function yearHasOpenings(financialYear) {
  const year = parseFinancialYear(financialYear)
  if (!year) return false
  const row = await AccountYearOpening.findOne({ financialYear: year }).select('_id').lean()
  return Boolean(row)
}

async function aggregateNetByAccount({ beforeDate = null, startDate = null, endDate = null } = {}) {
  const match = { isDeleted: { $ne: true } }
  if (beforeDate) match.date = { $lt: beforeDate }
  else if (startDate || endDate) {
    match.date = {}
    if (startDate) match.date.$gte = startDate
    if (endDate) match.date.$lte = endDate
  }

  const amountExpr = { $multiply: ['$amount', { $ifNull: ['$exchangeRate', 1] }] }
  const [debits, credits] = await Promise.all([
    Ledger.aggregate([
      { $match: match },
      { $group: { _id: '$debitAccountId', total: { $sum: amountExpr } } },
    ]),
    Ledger.aggregate([
      { $match: match },
      { $group: { _id: '$creditAccountId', total: { $sum: amountExpr } } },
    ]),
  ])

  const map = new Map()
  debits.forEach((row) => {
    if (!row?._id) return
    const key = String(row._id)
    map.set(key, (map.get(key) || 0) + Number(row.total || 0))
  })
  credits.forEach((row) => {
    if (!row?._id) return
    const key = String(row._id)
    map.set(key, (map.get(key) || 0) - Number(row.total || 0))
  })
  return map
}

async function resolveYearBooks(req) {
  const year = readRequestFinancialYear(req)
  if (!year) return { year: null, active: false, openingMap: new Map(), bounds: null }
  const active = await yearHasOpenings(year)
  return {
    year,
    active,
    openingMap: active ? await loadOpeningMap(year) : new Map(),
    bounds: financialYearBounds(year),
  }
}

function openingForAccount(account, openingMap, fallbackOpening) {
  const key = String(account?._id || account?.id || '')
  if (key && openingMap.has(key)) return Number(openingMap.get(key) || 0)
  return Number(fallbackOpening ?? account?.openingBalance ?? 0)
}

async function applyYearOpeningsToAccounts(accounts, financialYear) {
  const list = Array.isArray(accounts) ? accounts : []
  const year = parseFinancialYear(financialYear)
  if (!year || !list.length) return list
  const openingMap = await loadOpeningMap(year)
  if (!openingMap.size) return list
  return list.map((account) => {
    const plain = typeof account?.toObject === 'function' ? account.toObject() : { ...account }
    plain.openingBalance = openingForAccount(plain, openingMap, plain.openingBalance)
    plain.financialYear = year
    return plain
  })
}

function findRetainedEarningsAccount(accounts) {
  const list = Array.isArray(accounts) ? accounts : []
  return list.find((account) => String(account.accountCode || '') === RETAINED_EARNINGS_CODE)
    || list.find((account) => /retained earnings/i.test(String(account.accountName || '')))
    || null
}

function yearLedgerDateMatch(yearBooks, existingDate = null) {
  if (!yearBooks?.active || !yearBooks.bounds) return existingDate || null
  const start = yearBooks.bounds.startDate
  const end = yearBooks.bounds.endDate
  const existingStart = existingDate?.$gte ? new Date(existingDate.$gte) : null
  const existingEnd = existingDate?.$lte ? new Date(existingDate.$lte) : null
  return {
    $gte: existingStart && existingStart > start ? existingStart : start,
    $lte: existingEnd && existingEnd < end ? existingEnd : end,
  }
}

/**
 * Next-year openings:
 * - Income and expense close to zero.
 * - Retained earnings = prior retained earnings + net P&L (all income and expenses).
 * - Every other account balance carries forward.
 */
function buildNextYearOpenings(accounts, closings, retained) {
  const list = Array.isArray(accounts) ? accounts : []
  let profitAndLoss = 0
  list.forEach((account) => {
    if (account.accountType === 'Income' || account.accountType === 'Expense') {
      profitAndLoss += Number(closings.get(String(account._id))?.closing || 0)
    }
  })

  if (!retained && Math.abs(profitAndLoss) >= 0.005) {
    const err = new Error('Year-end needs a Retained Earnings account (3100) before profit and loss can be closed.')
    err.status = 400
    throw err
  }

  return {
    profitAndLoss: toMoney(profitAndLoss),
    openings: list.map((account) => {
      const row = closings.get(String(account._id))
      let openingBalance = Number(row?.closing || 0)
      if (account.accountType === 'Income' || account.accountType === 'Expense') {
        openingBalance = 0
      } else if (retained && String(account._id) === String(retained._id)) {
        openingBalance = Number(row?.closing || 0) + profitAndLoss
      }
      return {
        accountId: account._id,
        accountCode: account.accountCode,
        openingBalance,
      }
    }),
  }
}

async function upsertOpenings(financialYear, rows, sourceYear) {
  if (!rows.length) return
  await AccountYearOpening.bulkWrite(rows.map((row) => ({
    updateOne: {
      filter: { financialYear, accountId: row.accountId },
      update: {
        $set: {
          financialYear,
          accountId: row.accountId,
          accountCode: row.accountCode || '',
          openingBalance: toMoney(row.openingBalance),
          sourceYear: sourceYear ?? null,
        },
      },
      upsert: true,
    },
  })))
}

/**
 * Snapshot openings for the closed year, then carry closings into the next year.
 * Income and expense restart at zero. Other balances carry forward.
 * Retained earnings receives the year's net profit and loss.
 */
async function carryForwardYearEnd(financialYear) {
  const year = parseFinancialYear(financialYear)
  if (!year) {
    const err = new Error('Financial year is required for year-end carry forward.')
    err.status = 400
    throw err
  }

  const bounds = financialYearBounds(year)
  const accounts = await ChartOfAccount.find({}).select('_id accountCode accountName accountType openingBalance').lean()
  const existingOpenings = await loadOpeningMap(year)
  const priorNet = existingOpenings.size
    ? new Map()
    : await aggregateNetByAccount({ beforeDate: bounds.startDate })
  const yearNet = await aggregateNetByAccount({ startDate: bounds.startDate, endDate: bounds.endDate })

  const closedYearOpenings = []
  const closings = new Map()
  accounts.forEach((account) => {
    const key = String(account._id)
    const opening = existingOpenings.has(key)
      ? Number(existingOpenings.get(key) || 0)
      : Number(account.openingBalance || 0) + Number(priorNet.get(key) || 0)
    const closing = opening + Number(yearNet.get(key) || 0)
    closedYearOpenings.push({
      accountId: account._id,
      accountCode: account.accountCode,
      openingBalance: opening,
    })
    closings.set(key, { account, opening, closing })
  })

  await upsertOpenings(year, closedYearOpenings, year - 1)

  const retained = findRetainedEarningsAccount(accounts)
  const nextYear = year + 1
  const carried = buildNextYearOpenings(accounts, closings, retained)

  await upsertOpenings(nextYear, carried.openings, year)

  return {
    closedYear: year,
    nextYear,
    accountsUpdated: carried.openings.length,
    retainedEarningsAccount: retained ? retained.accountCode : null,
    profitAndLossTransferred: carried.profitAndLoss,
  }
}

async function clearCarriedOpenings(financialYear) {
  const year = parseFinancialYear(financialYear)
  if (!year) return { deleted: 0 }
  const nextYear = year + 1
  const result = await AccountYearOpening.deleteMany({
    financialYear: nextYear,
    sourceYear: year,
  })
  return { deleted: Number(result?.deletedCount || 0), nextYear }
}

async function nextYearHasLedgerActivity(financialYear) {
  const bounds = financialYearBounds(Number(financialYear) + 1)
  if (!bounds) return false
  const row = await Ledger.findOne({
    isDeleted: { $ne: true },
    date: { $gte: bounds.startDate, $lte: bounds.endDate },
  }).select('_id').lean()
  return Boolean(row)
}

module.exports = {
  loadOpeningMap,
  yearHasOpenings,
  resolveYearBooks,
  openingForAccount,
  applyYearOpeningsToAccounts,
  yearLedgerDateMatch,
  buildNextYearOpenings,
  findRetainedEarningsAccount,
  carryForwardYearEnd,
  clearCarriedOpenings,
  nextYearHasLedgerActivity,
  aggregateNetByAccount,
  ledgerAmount,
}
