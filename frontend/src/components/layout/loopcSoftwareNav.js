/** LOOPC software sidebar. Other tenants keep the existing Workspace / Departments / ERP groups. */

export function isLoopcSoftwareShell(branding) {
  return String(branding?.key || '').trim().toLowerCase() === 'loopc' && branding?.softwareShell === true
}

const MODULE_GROUPS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: 'dashboard',
    match: (item) => item.id === 'overview',
  },
  {
    id: 'erp',
    label: 'ERP',
    icon: 'erp',
    match: (item) => item.group === 'erp' && item.erpSub === 'dashboard',
  },
  {
    id: 'accounting',
    label: 'Accounting',
    icon: 'accounting',
    match: (item) => item.group === 'erp' && [
      'accounts', 'mappings', 'settings', 'currencies', 'enquiry', 'ledger',
      'period-closing', 'transactions', 'vouchers',
    ].includes(item.erpSub),
  },
  {
    id: 'sales',
    label: 'Sales & Purchase',
    icon: 'sales',
    match: (item) => item.id === 'sales' || item.id === 'finance' || item.id === 'procurement-plus'
      || item.erpSub === 'customers' || item.erpSub === 'vendors',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: 'analytics',
    match: (item) => item.erpSub === 'reports' || item.erpSub === 'activity-log',
  },
  {
    id: 'company',
    label: 'Company',
    icon: 'company',
    match: (item) => ['chat', 'master-settings', 'hr', 'compliance', 'operations', 'training', 'admin'].includes(item.id),
  },
]

export function buildLoopcSoftwareNav({ mainItems = [], deptItems = [], erpItems = [], adminItems = [] } = {}) {
  const pool = [...mainItems, ...deptItems, ...erpItems, ...adminItems]
  const used = new Set()
  return MODULE_GROUPS.map((group) => {
    const items = pool.filter((item) => {
      if (used.has(item.id) || !group.match(item)) return false
      used.add(item.id)
      return true
    })
    return { ...group, items }
  }).filter((group) => group.items.length > 0)
}
