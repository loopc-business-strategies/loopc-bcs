/**
 * Smallest-available employee code allocation per tenant.
 * - loopc: Lc/emp/0001 .. Lc/emp/9999
 * - default (mg, etc.): EMP-001 .. EMP-999
 * ARCH-* and oversized numeric codes do not occupy the pool.
 */
const { getActiveTenantKey } = require('../db/tenantModelProxy')

const MAX_SUFFIX = 999

function resolveEmployeeCodeSpec(tenant) {
  const key = String(tenant || getActiveTenantKey() || '').trim().toLowerCase()
  if (key === 'loopc') {
    return {
      prefix: 'LOOPC/EMP/',
      prefixRe: /^LOOPC\/EMP\//i,
      codeRe: /^(?:LOOPC\/EMP\/)?(\d+)$/i,
      canonicalRe: /^LOOPC\/EMP\/(\d{4})$/i,
      occupiedRe: /^LOOPC\/EMP\/(\d{1,4})$/i,
      archOriginalRe: /^ARCH-(LOOPC\/EMP\/\d{4})(?:-|$)/i,
      digits: 4,
      maxSuffix: 9999,
    }
  }
  return {
    prefix: 'EMP-',
    prefixRe: /^EMP-/i,
    codeRe: /^(?:EMP-)?(\d+)$/i,
    canonicalRe: /^EMP-(\d{3})$/i,
    occupiedRe: /^EMP-(\d{1,3})$/i,
    archOriginalRe: /^ARCH-(EMP-\d{3})(?:-|$)/i,
    digits: 3,
    maxSuffix: MAX_SUFFIX,
  }
}

function parseEmployeeCodeSuffix(code, tenant) {
  const spec = resolveEmployeeCodeSpec(tenant)
  const match = String(code || '').trim().match(spec.codeRe)
  if (!match) return 0
  return Number(match[1]) || 0
}

/** True when code is canonical for the active tenant (e.g. EMP-001..999 or Lc/emp/0001..9999). */
function isCanonicalEmployeeCode(code, tenant) {
  const spec = resolveEmployeeCodeSpec(tenant)
  const raw = String(code || '').trim()
  const match = raw.match(spec.canonicalRe)
  if (!match) return false
  const n = Number(match[1])
  return Number.isInteger(n) && n >= 1 && n <= spec.maxSuffix
}

/**
 * Format n as canonical employee code for the active tenant.
 */
function formatEmployeeCode(n, tenant) {
  const spec = resolveEmployeeCodeSpec(tenant)
  const num = Number(n)
  if (!Number.isInteger(num) || num < 1 || num > spec.maxSuffix) {
    throw new Error(`Employee code suffix must be an integer from 1 to ${spec.maxSuffix}`)
  }
  return `${spec.prefix}${String(num).padStart(spec.digits, '0')}`
}

/**
 * Occupied suffixes in the active tenant's pool from a list of codes.
 * Ignores ARCH-*, non-matching codes, and oversized codes.
 */
function collectOccupiedSuffixes(codes = [], tenant) {
  const spec = resolveEmployeeCodeSpec(tenant)
  const occupied = new Set()
  for (const code of codes) {
    const raw = String(code || '').trim()
    const match = raw.match(spec.occupiedRe)
    if (!match) continue
    const n = Number(match[1])
    if (Number.isInteger(n) && n >= 1 && n <= spec.maxSuffix) {
      occupied.add(n)
    }
  }
  return occupied
}

/**
 * Smallest free canonical employee code among all docs in the tenant.
 */
async function allocateNextEmployeeCode(Model, tenant) {
  const spec = resolveEmployeeCodeSpec(tenant)
  const rows = await Model.find({})
    .select('employeeCode')
    .lean()
  const occupied = collectOccupiedSuffixes(rows.map((row) => row.employeeCode), tenant)
  for (let n = 1; n <= spec.maxSuffix; n += 1) {
    if (!occupied.has(n)) {
      return formatEmployeeCode(n, tenant)
    }
  }
  const err = new Error(`No free employee codes left (${formatEmployeeCode(1, tenant)} to ${formatEmployeeCode(spec.maxSuffix, tenant)}).`)
  err.code = 'EMP_CODE_POOL_EXHAUSTED'
  throw err
}

async function employeeCodeExists(Model, code, excludeId = null) {
  const normalized = String(code || '').trim()
  if (!normalized) return false
  const q = { employeeCode: new RegExp(`^${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
  if (excludeId) q._id = { $ne: excludeId }
  const hit = await Model.findOne(q).select('_id').lean()
  return Boolean(hit)
}

/**
 * Normalize bare digits or prefixed code to canonical format for the active tenant.
 * Oversized numeric codes return '' (invalid for assignment).
 * Non-numeric codes are left unchanged (legacy labels).
 */
function normalizeEmployeeCodeFormat(code, tenant) {
  const spec = resolveEmployeeCodeSpec(tenant)
  const raw = String(code || '').trim()
  if (!raw) return ''
  if (spec.codeRe.test(raw)) {
    const digits = String(raw).replace(spec.prefixRe, '')
    if (digits.length > spec.digits) return ''
    const n = Number(digits)
    if (!Number.isInteger(n) || n < 1 || n > spec.maxSuffix) return ''
    return formatEmployeeCode(n, tenant)
  }
  return raw
}

/**
 * Build unique ARCH-{code}-shortId for soft-deleted rows.
 */
function archiveEmployeeCodeLabel(code, employeeId) {
  const shortId = String(employeeId || '').slice(-6) || 'x'
  const raw = String(code || '').trim() || 'CODE'
  const base = `ARCH-${raw}-${shortId}`
  return base.slice(0, 40)
}

/**
 * Prefer client code when canonical + unique; otherwise allocate smallest free code.
 */
async function resolveEmployeeCodeForCreate(Model, requestedCode, excludeId = null, tenant) {
  const requested = normalizeEmployeeCodeFormat(String(requestedCode || '').trim(), tenant)
  if (requested && isCanonicalEmployeeCode(requested, tenant) && !(await employeeCodeExists(Model, requested, excludeId))) {
    return requested
  }
  return allocateNextEmployeeCode(Model, tenant)
}

/**
 * Free codes on soft-delete by renaming to ARCH-… (history stays on the same _id).
 * Returns the new archived code, or null if no rename was needed.
 */
async function releaseEmployeeCodeOnArchive(Model, employee) {
  if (!employee?._id) return null
  const current = String(employee.employeeCode || '').trim()
  if (!current) return null
  if (/^ARCH-/i.test(current)) return null

  let archived = archiveEmployeeCodeLabel(current, employee._id)
  let attempts = 0
  while (await employeeCodeExists(Model, archived, employee._id)) {
    attempts += 1
    archived = archiveEmployeeCodeLabel(`${current}-${attempts}`, employee._id)
    if (attempts > 20) break
  }

  await Model.updateOne(
    { _id: employee._id },
    { $set: { employeeCode: archived } },
    { strict: false },
  )
  return archived
}

/** Prefer original canonical code encoded in ARCH-{code}-… when reactivating. */
function originalCodeFromArchived(code, tenant) {
  const spec = resolveEmployeeCodeSpec(tenant)
  const raw = String(code || '').trim()
  if (isCanonicalEmployeeCode(raw, tenant)) return formatEmployeeCode(parseEmployeeCodeSuffix(raw, tenant), tenant)
  const match = raw.match(spec.archOriginalRe)
  if (!match) return ''
  if (!isCanonicalEmployeeCode(match[1], tenant)) return ''
  return formatEmployeeCode(parseEmployeeCodeSuffix(match[1], tenant), tenant)
}

/**
 * Reactivate: restore original canonical code if free; otherwise allocate smallest available.
 */
async function restoreOrAllocateOnReactivate(Model, employee, tenant) {
  const preferred = originalCodeFromArchived(employee?.employeeCode, tenant)
  if (preferred && !(await employeeCodeExists(Model, preferred, employee._id))) {
    return preferred
  }
  if (isCanonicalEmployeeCode(employee?.employeeCode, tenant)
    && !(await employeeCodeExists(Model, employee.employeeCode, employee._id))) {
    return formatEmployeeCode(parseEmployeeCodeSuffix(employee.employeeCode, tenant), tenant)
  }
  return allocateNextEmployeeCode(Model, tenant)
}

module.exports = {
  MAX_SUFFIX,
  resolveEmployeeCodeSpec,
  parseEmployeeCodeSuffix,
  formatEmployeeCode,
  isCanonicalEmployeeCode,
  collectOccupiedSuffixes,
  normalizeEmployeeCodeFormat,
  archiveEmployeeCodeLabel,
  allocateNextEmployeeCode,
  employeeCodeExists,
  resolveEmployeeCodeForCreate,
  releaseEmployeeCodeOnArchive,
  originalCodeFromArchived,
  restoreOrAllocateOnReactivate,
}
