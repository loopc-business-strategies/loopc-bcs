import { DAILY_SHORTCUTS } from './OverviewCommandBar'

export default function QuickActions({ onAction, onOpenCommandBar, isReadOnly }) {
  const items = isReadOnly
    ? DAILY_SHORTCUTS.filter((s) => s.id === 'bank')
    : DAILY_SHORTCUTS

  return (
    <section
      aria-label="Quick Actions"
      className="bg-white border border-gray-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2.5"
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
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 hover:border-gray-300 text-xs font-medium text-gray-800 whitespace-nowrap shrink-0 transition-colors"
          >
            <kbd className="text-[10px] font-mono px-1 py-0.2 rounded border border-gray-300 bg-white text-gray-600">
              {item.key}
            </kbd>
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenCommandBar}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 transition-colors"
        >
          <span>Command Bar</span>
          <kbd className="text-[10px] font-mono px-1 rounded border border-gray-300 bg-gray-50 text-gray-500">
            Ctrl+K
          </kbd>
        </button>
        <button
          type="button"
          onClick={onOpenCommandBar}
          title="All shortcuts"
          aria-label="All shortcuts"
          className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-mono text-gray-600"
        >
          ?
        </button>
      </div>
    </section>
  )
}
