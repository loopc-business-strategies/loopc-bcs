import { DAILY_SHORTCUTS } from './OverviewCommandBar'

export default function QuickActions({ onAction, onOpenCommandBar, isReadOnly }) {
  const items = isReadOnly
    ? DAILY_SHORTCUTS.filter((s) => s.id === 'bank')
    : DAILY_SHORTCUTS

  return (
    <section
      aria-label="Quick Actions"
      style={{ padding: '12px 16px' }}
      className="bg-white border border-gray-200 rounded-xl flex flex-wrap items-center justify-between gap-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mr-1 whitespace-nowrap shrink-0">
          Quick Actions
        </h2>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onAction(item.action)}
            style={{
              padding: '0 10px',
              height: 32,
              borderRadius: 8,
              border: '1px solid #E5E7EB',
              backgroundColor: '#F9FAFB',
              color: '#1F2937',
              fontSize: 12,
              fontWeight: 500,
            }}
            className="inline-flex items-center gap-1.5 hover:bg-gray-100 hover:border-gray-300 whitespace-nowrap shrink-0 transition-colors"
          >
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-gray-300 bg-white text-gray-600">
              {item.key}
            </kbd>
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommandBar}
          style={{
            padding: '0 10px',
            height: 32,
            borderRadius: 8,
            border: '1px solid #D1D5DB',
            backgroundColor: '#FFFFFF',
            color: '#374151',
            fontSize: 12,
            fontWeight: 500,
          }}
          className="inline-flex items-center gap-1.5 hover:bg-gray-50 whitespace-nowrap shrink-0 transition-colors"
        >
          <span>Command Bar</span>
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-gray-300 bg-gray-50 text-gray-500">
            Ctrl+K
          </kbd>
        </button>
        <button
          type="button"
          onClick={onOpenCommandBar}
          title="All shortcuts"
          aria-label="All shortcuts"
          style={{
            padding: 0,
            width: 32,
            height: 32,
            borderRadius: 8,
            border: '1px solid #E5E7EB',
            backgroundColor: '#F9FAFB',
            color: '#4B5563',
            fontSize: 12,
          }}
          className="inline-flex items-center justify-center hover:bg-gray-100 font-mono shrink-0"
        >
          ?
        </button>
      </div>
    </section>
  )
}
