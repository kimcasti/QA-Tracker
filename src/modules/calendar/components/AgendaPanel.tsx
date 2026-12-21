import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { PlusOutlined } from '@ant-design/icons';
import type { Ref } from 'react';
import { CalendarEventType } from '../../../types';
import { labelCalendarEventType } from '../../../i18n/labels';
import type { CalendarEntry, CalendarScope } from '../types';
import type { MarkerColor, ProjectMarker } from '../utils/projectMarkers';
import { formatShortDay, formatTimeRangeLabel } from '../utils/dateFormats';
import { formatConflictSummary, type ConflictMap, type EventConflict } from '../utils/conflicts';
import { ConflictIcon } from './ConflictIcon';

const EVENT_DOT_CLASS: Record<CalendarEventType, string> = {
  [CalendarEventType.TEST]: 'bg-qa-primary',
  [CalendarEventType.CLIENT_MEETING]: 'bg-qa-accent',
  [CalendarEventType.DEMO]: 'bg-qa-secondary',
  [CalendarEventType.ONBOARDING]: 'bg-qa-warning',
  [CalendarEventType.FOLLOW_UP]: 'bg-qa-success',
  [CalendarEventType.REMINDER]: 'bg-qa-danger',
};

export function EventDot({ type, size = 'md' }: { type: CalendarEventType; size?: 'sm' | 'md' }) {
  const sizeClass = size === 'sm' ? 'size-1.5' : 'size-2';
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full ${sizeClass} ${EVENT_DOT_CLASS[type] ?? 'bg-qa-secondary'}`}
    />
  );
}

const MARKER_SOLID_CLASS: Record<MarkerColor, string> = {
  primary: 'bg-qa-primary border-qa-primary',
  accent: 'bg-qa-accent border-qa-accent',
  success: 'bg-qa-success border-qa-success',
  warning: 'bg-qa-warning border-qa-warning',
  secondary: 'bg-qa-secondary border-qa-secondary',
  danger: 'bg-qa-danger border-qa-danger',
};
const MARKER_RING_CLASS: Record<MarkerColor, string> = {
  primary: 'bg-qa-card border-qa-primary',
  accent: 'bg-qa-card border-qa-accent',
  success: 'bg-qa-card border-qa-success',
  warning: 'bg-qa-card border-qa-warning',
  secondary: 'bg-qa-card border-qa-secondary',
  danger: 'bg-qa-card border-qa-danger',
};

/** Marca de un proyecto: color de marca, relleno o aro. Nunca es la única señal: el nombre va escrito. */
export function ProjectDot({ marker, size = 'md' }: { marker: ProjectMarker; size?: 'sm' | 'md' }) {
  const sizeClass = size === 'sm' ? 'size-2' : 'size-2.5';
  const colorClass = marker.variant === 'ring' ? MARKER_RING_CLASS[marker.color] : MARKER_SOLID_CLASS[marker.color];
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full border-2 ${sizeClass} ${colorClass}`}
    />
  );
}

/** El punto de un evento: el del tipo en el calendario del proyecto, el del proyecto en el del workspace. */
export function EventMark({
  entry,
  scope,
  size = 'md',
}: {
  entry: CalendarEntry;
  scope: CalendarScope;
  size?: 'sm' | 'md';
}) {
  if (scope === 'workspace' && entry.project) return <ProjectDot marker={entry.project.marker} size={size} />;
  return <EventDot type={entry.plan.eventType} size={size} />;
}

export function EventRow({
  entry,
  scope,
  showDate,
  onOpen,
  conflicts,
}: {
  entry: CalendarEntry;
  scope: CalendarScope;
  showDate: boolean;
  onOpen: (entry: CalendarEntry) => void;
  conflicts?: EventConflict[];
}) {
  const { t } = useTranslation();
  const { plan, local } = entry;
  const details = [
    scope === 'workspace' ? entry.project?.name || '' : '',
    labelCalendarEventType(plan.eventType),
    local.time ? formatTimeRangeLabel(local.time, local.endTime) : '',
    local.timezoneUnconfirmed ? t('workspace.calendar.zone_unconfirmed') : '',
    plan.owner || '',
  ].filter(Boolean);

  return (
    <button
      type="button"
      onClick={() => onOpen(entry)}
      className="flex min-h-11 w-full items-start gap-2 rounded-xl px-2 py-2 text-left hover:bg-qa-accent-soft"
    >
      <span className="mt-1.5 flex shrink-0">
        <EventMark entry={entry} scope={scope} />
      </span>
      <span className="block min-w-0 flex-1">
        <span className="block break-words text-sm font-medium text-qa-text">{plan.title}</span>
        <span className="block break-words text-xs text-qa-secondary">{details.join(' · ')}</span>
        {conflicts && conflicts.length > 0 && (
          <span className="mt-0.5 flex items-start gap-1.5 text-xs font-medium text-qa-text">
            <ConflictIcon className="mt-0.5" />
            <span className="min-w-0 break-words">{formatConflictSummary(conflicts)}</span>
          </span>
        )}
      </span>
      {showDate && (
        <span className="mt-0.5 shrink-0 text-xs font-semibold text-qa-secondary">
          {formatShortDay(local.date)}
        </span>
      )}
    </button>
  );
}

export function AgendaPanel({
  scope,
  title,
  subtitle,
  entries,
  showDate,
  emptyText,
  onOpenEvent,
  onAdd,
  panelRef,
  conflicts,
}: {
  scope: CalendarScope;
  title: string;
  subtitle?: string;
  entries: CalendarEntry[];
  showDate: boolean;
  emptyText: string;
  onOpenEvent: (entry: CalendarEntry) => void;
  onAdd?: () => void;
  panelRef?: Ref<HTMLDivElement>;
  conflicts?: ConflictMap;
}) {
  const { t } = useTranslation();
  return (
    <div ref={panelRef} className="min-w-0 rounded-2xl border border-qa-border bg-qa-card p-4">
      <div className="mb-2 flex flex-col gap-3 md:flex-row md:items-center md:justify-between 2xl:flex-col 2xl:items-stretch">
        <div className="min-w-0">
          <h3 className="m-0 break-words text-base font-semibold text-qa-text">{title}</h3>
          {subtitle && <div className="text-xs text-qa-secondary">{subtitle}</div>}
        </div>
        {onAdd && (
          <Button icon={<PlusOutlined />} onClick={onAdd} className="!h-11 !w-full md:!w-auto 2xl:!w-full">
            {t('workspace.calendar.add_event_day')}
          </Button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="m-0 py-2 text-sm text-qa-secondary">{emptyText}</p>
      ) : (
        <div className="grid grid-cols-1 gap-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-1">
          {entries.map(entry => (
            <EventRow key={entry.plan.id} entry={entry} scope={scope} showDate={showDate} onOpen={onOpenEvent} conflicts={conflicts?.get(entry.plan.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
