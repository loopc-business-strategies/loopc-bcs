/* eslint-disable no-console */
/**
 * One-time MG catch-up: reduce Balance 22K Alloy by AML gold metal loss (2.4816 g pure)
 * so stock pure reflects process loss already booked on 5500 / AML.
 *
 * Does NOT create another AML voucher.
 *
 * Usage:
 *   node scripts/ops-misc/catchup-aml-gold-inventory-loss.js           # dry-run
 *   node scripts/ops-misc/catchup-aml-gold-inventory-loss.js --apply   # write StockMovement
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../backend/.env.live-backup.local') })
require('../../backend/utils/configureAtlasDns')
const { getTenantUri } = require('../../backend/config/tenants')
const { connectTenant } = require('../../backend/db/tenantConnections')
const { runWithTenantConnection } = require('../../backend/db/tenantModelProxy')
const { catalogOnHandFromMovements } = require('../../backend/utils/catalogOnHandQuantity')

const CATCHUP_REASON = 'Metal loss inventory catch-up (AML gold 2.4816 g · historical)'
const TARGET_AML_GOLD = 2.4816
const BALANCE_PURITY = 0.916667
const APPLY = process.argv.includes('--apply')

function withDbName(uri, dbName) {
  const raw = String(uri || '')
  const q = raw.indexOf('?')
  const noQuery = q >= 0 ? raw.slice(0, q) : raw
  const query = q >= 0 ? raw.slice(q) : ''
  const slash = noQuery.lastIndexOf('/')
  if (slash < 0) return raw
  return `${noQuery.slice(0, slash + 1)}${dbName}${query}`
}

function toQty(n) {
  return Math.round(Number(n || 0) * 10000) / 10000
}

function lineMetal(line = {}) {
  const t = `${line.stockCode || ''} ${line.productType || ''} ${line.narration || ''}`.toLowerCase()
  if (/cadm|xcd/.test(t) || String(line.stockCode || '').toUpperCase() === 'CADMIUM') return 'CADMIUM'
  if (/copp|xcu/.test(t)) return 'COPPER'
  if (/silv|xag/.test(t)) return 'XAG'
  if (/gold|xau|alloy/.test(t)) return 'XAU'
  return 'OTHER'
}

function purityOf(item) {
  const p = Number(item?.purity ?? 0)
  if (p > 1.5) return p / 100
  if (p > 0) return p
  const n = String(item?.name || '')
  if (/22\s*k/i.test(n)) return BALANCE_PURITY
  if (/18\s*k/i.test(n)) return 0.75
  if (/14\s*k/i.test(n)) return 0.585
  if (/gold\s*bar/i.test(n)) return 1
  return 0
}

async function stockPureGold(InventoryItem) {
  const names = ['Balance 22K Alloy', '22k Gold Jewelry', 'Gold Bar', '18k Gold Jewelry', '14 k chain']
  let pure = 0
  const rows = []
  for (const name of names) {
    const item = await InventoryItem.findOne({
      name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      isDeleted: { $ne: true },
    }).lean()
    const qty = toQty(item?.onHandQuantity ?? item?.quantity ?? 0)
    const pur = purityOf(item || { name })
    const p = toQty(qty * pur)
    pure = toQty(pure + p)
    rows.push({ name, gross: qty, purity: pur, pure: p })
  }
  return { pure, rows }
}

;(async () => {
  process.env.MONGO_URI_MG = withDbName(process.env.MONGO_URI_MG || getTenantUri('mg'), 'ops-dashboard')
  const connection = await connectTenant('mg')
  await runWithTenantConnection(connection, 'mg', async () => {
    const InventoryItem = require('../../backend/models/InventoryItem')
    const StockMovement = require('../../backend/models/StockMovement')
    const Transaction = require('../../backend/models/Transaction')
    const User = require('../../backend/models/User')

    const amls = await Transaction.find({
      type: 'metal_payment',
      isDeleted: { $ne: true },
      status: { $nin: ['void', 'cancelled'] },
      'voucherMeta.vocNo': /^AML-/i,
    })
      .select('voucherMeta')
      .lean()

    let amlGold = 0
    for (const tx of amls) {
      for (const line of tx.voucherMeta?.lineItems || []) {
        if (lineMetal(line) === 'XAU') {
          amlGold = toQty(amlGold + Number(line.grossWeight || line.pureWeight || 0))
        }
      }
    }
    console.log({ mode: APPLY ? 'APPLY' : 'DRY_RUN', amlGold, expected: TARGET_AML_GOLD })
    if (Math.abs(amlGold - TARGET_AML_GOLD) > 0.001) {
      throw new Error(`AML gold ${amlGold} ≠ expected ${TARGET_AML_GOLD} — abort catch-up`)
    }

    const existing = await StockMovement.findOne({
      isDeleted: { $ne: true },
      reason: CATCHUP_REASON,
    }).lean()
    if (existing) {
      console.log('Catch-up already applied:', {
        movementId: String(existing._id),
        change: existing.change,
        at: existing.createdAt,
      })
      const after = await stockPureGold(InventoryItem)
      console.log('Current stock pure:', after.pure)
      return
    }

    const balance = await InventoryItem.findOne({
      name: /^Balance 22K Alloy$/i,
      isDeleted: { $ne: true },
    })
    if (!balance) throw new Error('Balance 22K Alloy not found')

    const beforeOnHand = await catalogOnHandFromMovements(StockMovement, balance._id)
    const grossOut = toQty(TARGET_AML_GOLD / BALANCE_PURITY)
    const beforeStock = await stockPureGold(InventoryItem)

    console.log({
      balanceId: String(balance._id),
      beforeOnHand,
      grossOut,
      pureOut: TARGET_AML_GOLD,
      stockPureBefore: beforeStock.pure,
      stockPureAfterExpected: toQty(beforeStock.pure - TARGET_AML_GOLD),
    })

    if (beforeOnHand + 0.0005 < grossOut) {
      throw new Error(`Insufficient Balance 22K on hand (${beforeOnHand}) for catch-up OUT ${grossOut}`)
    }

    if (!APPLY) {
      console.log('Dry-run only. Re-run with --apply to post StockMovement.')
      return
    }

    const actor = await User.findOne({ role: { $in: ['super_admin', 'admin'] } })
      .select('name')
      .lean()
    const afterQty = toQty(beforeOnHand - grossOut)
    balance.quantity = afterQty
    if (actor?._id) balance.updatedBy = actor._id
    await balance.save()

    await StockMovement.create({
      itemId: balance._id,
      itemName: balance.name,
      change: -grossOut,
      quantityBefore: beforeOnHand,
      quantityAfter: afterQty,
      reason: CATCHUP_REASON,
      actorId: actor?._id || null,
      actorName: actor?.name || 'catchup-script',
    })

    const afterStock = await stockPureGold(InventoryItem)
    console.log('Applied catch-up:', {
      balanceAfter: afterQty,
      stockPureAfter: afterStock.pure,
      amlGoldUnchanged: amlGold,
    })
    console.table(afterStock.rows)
  })
  await connection.close?.()
  process.exit(0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
