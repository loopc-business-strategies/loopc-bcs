const { describe, expect, test } = require('@jest/globals')
const {
  accumulateTrialMetalGrams,
  hasMetalGrams,
  presentMetalGrams,
} = require('../services/erpAccounting/trialBalanceMetalGrams')

describe('trial balance metal grams', () => {
  const accountsById = new Map([
    ['party-1', 'party-1'],
    ['cash-1', 'cash-1'],
  ])
  const accountsByCode = new Map([['1319', 'party-1']])

  test('debits an unfixed sale and credits an unfixed purchase on the party, split by metal', () => {
    const totals = accumulateTrialMetalGrams([
      {
        type: 'sale',
        date: '2026-10-11T00:00:00.000Z',
        voucherMeta: {
          fixingType: 'non-fixing',
          partyAccountId: 'party-1',
          lineItems: [{ stockCode: 'GOLD', pureWeight: 10 }],
        },
      },
      {
        type: 'purchase',
        date: '2026-10-11T00:00:00.000Z',
        voucherMeta: {
          fixingType: 'non-fixing',
          partyCode: '1319',
          lineItems: [{ stockCode: 'SILVER BAR', pureWeight: 4 }],
        },
      },
      {
        type: 'payment',
        date: '2026-10-12T00:00:00.000Z',
        voucherMeta: {
          partyAccountId: 'cash-1',
          lineItems: [{ stockCode: 'GOLD', pureWeight: 100 }],
        },
      },
    ], { accountsById, accountsByCode, endDate: new Date('2026-10-12T23:59:59.999Z') })

    const party = presentMetalGrams(totals.get('party-1'))
    expect(party.goldDebit).toBe(10)
    expect(party.goldNet).toBe(10)
    expect(party.silverCredit).toBe(4)
    expect(party.silverNet).toBe(-4)
    expect(totals.has('cash-1')).toBe(false)
    expect(hasMetalGrams(party)).toBe(true)
  })

  test('fixed purchases and sales carry value only, no metal position', () => {
    const totals = accumulateTrialMetalGrams([
      {
        type: 'purchase',
        date: '2026-10-17T00:00:00.000Z',
        voucherMeta: { fixingType: 'fixing', partyAccountId: 'party-1', lineItems: [{ stockCode: 'GOLD', pureWeight: 200 }] },
      },
      {
        type: 'sale',
        date: '2026-10-18T00:00:00.000Z',
        voucherMeta: { partyAccountId: 'party-1', lineItems: [{ stockCode: 'GOLD', pureWeight: 50 }] },
      },
    ], { accountsById, accountsByCode })
    expect(totals.has('party-1')).toBe(false)
  })

  test('unfixed voucher grams are reduced by active fixings', () => {
    const totals = accumulateTrialMetalGrams([
      {
        type: 'purchase',
        date: '2026-11-19T00:00:00.000Z',
        voucherMeta: {
          fixingType: 'non-fixing',
          partyAccountId: 'party-1',
          lineItems: [{ stockCode: 'GOLD', pureWeight: 1000 }],
          fixings: [
            { metalCode: 'XAU', pureWeight: 400 },
            { metalCode: 'XAU', pureWeight: 100, isDeleted: true },
          ],
        },
      },
    ], { accountsById, accountsByCode })
    expect(presentMetalGrams(totals.get('party-1')).goldNet).toBe(-600)
  })

  test('confirmed direct deal fixings close grams on the customer account', () => {
    const totals = accumulateTrialMetalGrams([
      {
        type: 'sale',
        date: '2026-12-22T00:00:00.000Z',
        voucherMeta: {
          fixingType: 'non-fixing',
          partyAccountId: 'party-1',
          lineItems: [
            { stockCode: 'GOLD', pureWeight: 126.637 },
            { stockCode: 'GOLD', pureWeight: 1921.466 },
          ],
        },
      },
    ], {
      accountsById,
      accountsByCode,
      directDeals: [
        { status: 'confirmed', date: '2026-11-17', lineItems: [{ customerCode: '1319', direction: 'buy', metal: 'XAU', qty: 999.9, stockCode: 'GRAM' }] },
        { status: 'confirmed', date: '2026-11-27', lineItems: [{ customerCode: '1319', direction: 'buy', metal: 'XAU', qty: 999.9, stockCode: 'GRAM' }] },
        { status: 'cancelled', date: '2026-11-28', lineItems: [{ customerCode: '1319', direction: 'buy', metal: 'XAU', qty: 500, stockCode: 'GRAM' }] },
      ],
    })
    expect(presentMetalGrams(totals.get('party-1')).goldNet).toBeCloseTo(48.303, 3)
  })

  test('explicit XAU stock code counts as gold even when the product name says alloy', () => {
    const totals = accumulateTrialMetalGrams([
      {
        type: 'metal_payment',
        date: '2026-12-03T00:00:00.000Z',
        voucherMeta: {
          partyAccountId: 'party-1',
          lineItems: [
            { stockCode: 'XAU', productType: '22k alloyed gold', pureWeight: 2.4816 },
            { stockCode: 'XCU', productType: 'pure copper', pureWeight: 0.1462 },
            { stockCode: 'XAG', productType: 'silver pure', pureWeight: 0.0522 },
          ],
        },
      },
    ], { accountsById, accountsByCode })
    const party = presentMetalGrams(totals.get('party-1'))
    expect(party.goldNet).toBeCloseTo(2.482, 3)
    expect(party.alloyNet).toBeCloseTo(0.146, 3)
    expect(party.silverNet).toBeCloseTo(0.052, 3)
  })

  test('puts grams before the start date into the net only', () => {
    const totals = accumulateTrialMetalGrams([
      {
        type: 'metal_receipt',
        date: '2026-01-02T00:00:00.000Z',
        voucherMeta: {
          partyAccountId: 'party-1',
          lineItems: [{ productType: 'gold', grossWeight: 10, purity: 0.999 }],
        },
      },
    ], {
      accountsById,
      accountsByCode,
      startDate: new Date('2026-10-01T00:00:00.000Z'),
      endDate: new Date('2026-10-12T23:59:59.999Z'),
    })
    const party = presentMetalGrams(totals.get('party-1'))
    expect(party.goldDebit).toBe(0)
    expect(party.goldCredit).toBe(0)
    expect(party.goldNet).toBeCloseTo(-9.99, 2)
  })

  test('drops a hedged purchase from the gram columns when hedging is excluded', () => {
    const txs = [{
      type: 'purchase',
      date: '2026-10-11T00:00:00.000Z',
      voucherMeta: {
        fixingType: 'non-fixing',
        partyAccountId: 'party-1',
        hedge: true,
        lineItems: [{ stockCode: 'GOLD', pureWeight: 10 }],
      },
    }]
    const kept = accumulateTrialMetalGrams(txs, { accountsById, accountsByCode })
    const dropped = accumulateTrialMetalGrams(txs, { accountsById, accountsByCode, excludeHedging: true })
    expect(presentMetalGrams(kept.get('party-1')).goldNet).toBe(-10)
    expect(dropped.has('party-1')).toBe(false)
  })

  test('created-metal filter keeps only matching metal grams', () => {
    const txs = [
      {
        type: 'sale',
        date: '2026-10-11T00:00:00.000Z',
        voucherMeta: {
          fixingType: 'non-fixing',
          partyAccountId: 'party-1',
          lineItems: [
            { stockCode: 'GOLD', pureWeight: 10 },
            { stockCode: 'SILVER BAR', pureWeight: 4 },
          ],
        },
      },
    ]
    const goldOnly = accumulateTrialMetalGrams(txs, {
      accountsById,
      accountsByCode,
      metalType: 'XAU::stock-gold',
    })
    const party = presentMetalGrams(goldOnly.get('party-1'))
    expect(party.goldDebit).toBe(10)
    expect(party.silverDebit).toBe(0)
    expect(party.silverNet).toBe(0)
  })

  test('tracks platinum and alloy grams and filters them', () => {
    const txs = [
      {
        type: 'sale',
        date: '2026-10-11T00:00:00.000Z',
        voucherMeta: {
          fixingType: 'non-fixing',
          partyAccountId: 'party-1',
          lineItems: [
            { stockCode: 'PLAT', pureWeight: 3 },
            { stockCode: 'ALLO', pureWeight: 7 },
            { stockCode: 'GOLD', pureWeight: 2 },
          ],
        },
      },
    ]
    const all = presentMetalGrams(accumulateTrialMetalGrams(txs, { accountsById, accountsByCode }).get('party-1'))
    expect(all.platinumDebit).toBe(3)
    expect(all.platinumNet).toBe(3)
    expect(all.alloyDebit).toBe(7)
    expect(all.alloyNet).toBe(7)
    expect(all.goldDebit).toBe(2)

    const platOnly = presentMetalGrams(accumulateTrialMetalGrams(txs, {
      accountsById,
      accountsByCode,
      metalType: 'XPT::id::PLAT',
    }).get('party-1'))
    expect(platOnly.platinumNet).toBe(3)
    expect(platOnly.alloyNet).toBe(0)
    expect(platOnly.goldNet).toBe(0)
  })
})
