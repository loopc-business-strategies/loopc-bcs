import { useEffect, useMemo, useState } from 'react'

export const DAILY_SHORTCUTS = [
  { id: 'new-jv', key: 'J', label: 'New JV', keywords: 'journal voucher jv', action: 'New JV' },
  { id: 'payment', key: 'P', label: 'Payment', keywords: 'pay voucher payment', action: 'Payment' },
  { id: 'receipt', key: 'R', label: 'Receipt', keywords: 'rec voucher receipt', action: 'Receipt' },
  { id: 'metal-sale', key: 'M', label: 'Metal Sale', keywords: 'sale gold metal fixing', action: 'Metal Sale' },
  { id: 'expense', key: 'E', label: 'Expense', keywords: 'log expense finance', action: 'Log Expense' },
  { id: 'bank', key: 'B', label: 'Bank', keywords: 'bank balances ledger accounts', action: 'Bank Balances' },
]

export const EXTRA_COMMANDS = [
  { id: 'reports', label: 'ERP Reports', keywords: 'trial balance statement report', action: 'Generate Report' },
  { id: 'add-task', label: 'Add Task', keywords: 'task todo work', action: 'Add Task' },
  { id: 'add-employee', label: 'HR & Employees', keywords: 'hr employee attendance', action: 'Add Employee' },
  { id: 'add-customer', label: 'Customers', keywords: 'customer debtor party', action: 'Add Customer' },
  { id: 'add-supplier', label: 'Suppliers', keywords: 'supplier vendor creditor', action: 'Add Supplier' },
  { id: 'production', label: 'Open Production', keywords: 'floor batch alloy gold', action: 'Open Production' },
  { id: 'exceptions', label: 'Owner Exceptions', keywords: 'alerts exceptions owner', action: 'Owner Exceptions' },
  { id: 'add-lead', label: 'Sales & Leads', keywords: 'crm lead deal sales', action: 'Add Lead' },
]

export default function OverviewCommandBar({
  open,
  onClose,
  onAction,
  searchQuery,
  setSearchQuery,
  searchResults,
  searchLoading,
  onRunSearch,
  onNavigateResult,
  isReadOnly,
}) {
  const [selectedIndex, setSelectedIndex] = useState(0)

  const commands = useMemo(() => {
    const all = [...DAILY_SHORTCUTS, ...EXTRA_COMMANDS]
    const allowed = isReadOnly
      ? all.filter((c) => /bank|report|production|exception/i.test(c.label))
      : all
    const q = String(searchQuery || '').trim().toLowerCase()
    if (!q) return allowed
    return allowed.filter(
      (c) => c.label.toLowerCase().includes(q)
        || (c.keywords || '').toLowerCase().includes(q)
        || (c.key && c.key.toLowerCase() === q),
    )
  }, [searchQuery, isReadOnly])

  useEffect(() => {
    setSelectedIndex(0)
  }, [searchQuery, open])

  useEffect(() => {
    if (!open) return undefined
    const q = String(searchQuery || '').trim()
    if (q.length < 2) return undefined
    const timer = window.setTimeout(() => {
      onRunSearch?.()
    }, 220)
    return () => window.clearTimeout(timer)
  }, [open, searchQuery, onRunSearch])

  if (!open) return null

  const totalItems = commands.length + searchResults.length

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (totalItems > 0 ? (prev + 1) % totalItems : 0))
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (totalItems > 0 ? (prev - 1 + totalItems) % totalItems : 0))
      return
    }
    if (e.key === 'Enter' && totalItems > 0) {
      e.preventDefault()
      if (selectedIndex < commands.length) {
        const cmd = commands[selectedIndex]
        onClose()
        onAction(cmd.action)
      } else {
        const res = searchResults[selectedIndex - commands.length]
        if (res) {
          onClose()
          onNavigateResult(res)
        }
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-4 pt-20"
      role="dialog"
      aria-modal="true"
      aria-label="Command Bar"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-white rounded-xl shadow-xl w-full max-w-xl overflow-hidden border border-gray-200">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-200">
          <input
            className="flex-1 text-sm text-gray-900 placeholder-gray-400 outline-none bg-transparent"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a command, voucher, customer, or employee… (↑↓ Enter)"
            autoFocus
          />
          <kbd className="text-[11px] px-1.5 py-0.5 rounded border border-gray-300 bg-gray-50 text-gray-500">ESC</kbd>
        </div>

        <div className="max-h-96 overflow-auto divide-y divide-gray-100">
          {commands.length > 0 ? (
            <div className="p-2">
              <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-gray-400">
                Quick Commands
              </p>
              <ul>
                {commands.map((cmd, idx) => (
                  <li key={cmd.id}>
                    <button
                      type="button"
                      onClick={() => { onClose(); onAction(cmd.action) }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm text-left ${
                        idx === selectedIndex ? 'bg-gray-100 text-gray-900 font-medium' : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span>{cmd.label}</span>
                      {cmd.key ? (
                        <kbd className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-gray-300 bg-white text-gray-600">
                          {cmd.key}
                        </kbd>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {searchLoading || searchResults.length > 0 ? (
            <div className="p-2">
              <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-gray-400">
                {searchLoading ? 'Searching records…' : 'Records'}
              </p>
              <ul>
                {searchResults.map((r, rIdx) => {
                  const idx = commands.length + rIdx
                  return (
                    <li key={`${r.type}-${r.id}`}>
                      <button
                        type="button"
                        onClick={() => { onClose(); onNavigateResult(r) }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg ${
                          idx === selectedIndex ? 'bg-gray-100' : 'hover:bg-gray-50'
                        }`}
                      >
                        <div className="text-sm font-medium text-gray-900">
                          {r.label} <span className="text-xs text-gray-400 ml-1">{r.type}</span>
                        </div>
                        {r.subtitle ? <div className="text-xs text-gray-500">{r.subtitle}</div> : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}

          {!searchLoading && commands.length === 0 && searchResults.length === 0 ? (
            <div className="p-4 text-sm text-gray-500 text-center">No matching commands or records.</div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
