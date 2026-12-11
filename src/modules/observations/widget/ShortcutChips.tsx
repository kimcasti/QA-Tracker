import type { ObservationShortcut } from '../embed/types';
import type { WidgetMessages } from './messages';

interface Props {
  shortcuts: ObservationShortcut[];
  value?: string;
  onChange: (shortcut: ObservationShortcut | null) => void;
  t: WidgetMessages;
}

/** Chips de selección única (un toque) que clasifican la observación. */
export default function ShortcutChips({ shortcuts, value, onChange, t }: Props) {
  if (!shortcuts.length) return null;
  return (
    <div role="group" aria-labelledby="obs-shortcuts-title" className="mb-4">
      <p id="obs-shortcuts-title" className="mb-2 text-sm font-medium text-slate-700">
        {t.shortcutsTitle} <span className="font-normal text-slate-500">{t.shortcutsOptional}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {shortcuts.map(shortcut => {
          const selected = shortcut.id === value;
          return (
            <button
              key={shortcut.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? null : shortcut)}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-left text-sm leading-snug transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                selected
                  ? 'border-transparent bg-[#123f68] font-semibold text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-[#17b6d3] hover:bg-sky-50'
              }`}
            >
              {shortcut.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
