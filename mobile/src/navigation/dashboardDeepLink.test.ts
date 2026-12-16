import { describe, expect, it } from 'vitest'
import { buildBcsDashboardHref, parseIncomingDeepLink } from './dashboardDeepLink'

describe('dashboardDeepLink', () => {
  it('parses loopcbcs web-parity enquiry URL', () => {
    expect(parseIncomingDeepLink('loopcbcs://dashboard?tab=erp-enquiry&account=1000&view=statement')).toEqual({
      screen: 'erp',
      erpSubTab: 'enquiry',
      account: '1000',
      view: 'statement',
    })
  })

  it('keeps parsing legacy nexaops links during migration', () => {
    expect(parseIncomingDeepLink('nexaops://dashboard?tab=erp-enquiry&account=1000&view=statement')).toEqual({
      screen: 'erp',
      erpSubTab: 'enquiry',
      account: '1000',
      view: 'statement',
    })
  })

  it('keeps parsing legacy mgops links during migration', () => {
    expect(parseIncomingDeepLink('mgops://dashboard?tab=erp-enquiry&account=1000&view=statement')).toEqual({
      screen: 'erp',
      erpSubTab: 'enquiry',
      account: '1000',
      view: 'statement',
    })
  })

  it('parses https tenant dashboard links', () => {
    expect(parseIncomingDeepLink('https://mg.loopcstrategies.com/dashboard?tab=erp-enquiry&account=2100')).toEqual({
      screen: 'erp',
      erpSubTab: 'enquiry',
      account: '2100',
      view: undefined,
    })
  })

  it('parses bare /dashboard path as home', () => {
    expect(parseIncomingDeepLink('https://mg.loopcstrategies.com/dashboard')).toEqual({ screen: 'home' })
  })

  it('parses transactions tab deep link', () => {
    expect(parseIncomingDeepLink('loopcbcs://dashboard?tab=erp-transactions')).toEqual({
      screen: 'transactions',
      transactionId: undefined,
      vocNo: undefined,
    })
  })

  it('parses transactions deep link with transactionId', () => {
    expect(
      parseIncomingDeepLink(
        'loopcbcs://dashboard?tab=transactions&transactionId=507f1f77bcf86cd799439099',
      ),
    ).toEqual({
      screen: 'transactions',
      transactionId: '507f1f77bcf86cd799439099',
      vocNo: undefined,
    })
  })

  it('builds loopcbcs enquiry href', () => {
    expect(buildBcsDashboardHref({ account: '1000', view: 'statement' }))
      .toBe('loopcbcs://dashboard?tab=erp-enquiry&account=1000&view=statement')
  })
})
