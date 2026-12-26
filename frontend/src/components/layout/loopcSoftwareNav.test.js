import { describe, expect, it } from 'vitest'
import { buildLoopcSoftwareNav, isLoopcSoftwareShell } from './loopcSoftwareNav'

describe('loopc software nav', () => {
  it('turns the software shell on only for loopc', () => {
    expect(isLoopcSoftwareShell({ key: 'loopc', softwareShell: true })).toBe(true)
    expect(isLoopcSoftwareShell({ key: 'mg', softwareShell: true })).toBe(false)
    expect(isLoopcSoftwareShell({ key: 'loopc' })).toBe(false)
  })

  it('groups loopc screens and leaves jewelry modules out', () => {
    const groups = buildLoopcSoftwareNav({
      mainItems: [{ id: 'overview' }, { id: 'chat' }],
      deptItems: [{ id: 'sales' }, { id: 'hr' }],
      erpItems: [
        { id: 'erp-dashboard', group: 'erp', erpSub: 'dashboard' },
        { id: 'erp-accounts', group: 'erp', erpSub: 'accounts' },
        { id: 'erp-reports', group: 'erp', erpSub: 'reports' },
        { id: 'erp-customers', group: 'erp', erpSub: 'customers' },
      ],
      adminItems: [{ id: 'admin' }],
    })
    expect(groups.map((group) => group.label)).toEqual([
      'Dashboard',
      'ERP',
      'Accounting',
      'Sales & Purchase',
      'Analytics',
      'Company',
    ])
    expect(groups.flatMap((group) => group.items.map((item) => item.id))).not.toContain('erp-gold-alloy')
  })
})
