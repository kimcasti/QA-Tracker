import React, { useEffect, useState } from 'react';
import { BugitoEmpty } from '../bugito/BugitoEmpty';
import { Button, DatePicker, Input, Pagination, Tooltip, Typography } from 'antd';
import {
  ClockCircleOutlined,
  EditOutlined,
  MinusOutlined,
  PlusOutlined,
  SearchOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type { MeetingNote } from '../../types';
import { qaPalette, softSurface } from '../../theme/palette';
import {
  hasMeaningfulEvidenceContent,
  normalizeEvidenceHtml,
  stripHtmlToText,
} from '../../utils/evidenceRichText';
import {
  formatMeetingNoteDate,
  getMeetingParticipantCountLabel,
  getMeetingPreview,
} from './meetingNoteHelpers';

const { Paragraph } = Typography;

export const MEETING_NOTES_PAGE_SIZE = 6;

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightSearchMatch(value: string, query: string) {
  const source = String(value || '');
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return source;
  }

  const expression = new RegExp(`(${escapeRegExp(normalizedQuery)})`, 'ig');
  const segments = source.split(expression);

  return segments.map((segment, index) =>
    segment.toLocaleLowerCase() === normalizedQuery.toLocaleLowerCase() ? (
      <mark key={`${segment}-${index}`} className="rounded bg-qa-warning/25 px-1 py-0.5 text-inherit">
        {segment}
      </mark>
    ) : (
      <React.Fragment key={`${segment}-${index}`}>{segment}</React.Fragment>
    ),
  );
}

type MeetingNotesSummaryProps = {
  notes: number;
  participants: number;
};

/** Dos cifras planas con divisor vertical. La etiqueta nunca se corta ni se trunca. */
export function MeetingNotesSummary({ notes, participants }: MeetingNotesSummaryProps) {
  const items = [
    { label: 'Minutas', value: notes },
    { label: 'Participantes', value: participants },
  ];

  return (
    <dl className="m-0 grid grid-cols-2 py-4">
      {items.map((item, index) => (
        <div
          key={item.label}
          className={`flex min-w-0 flex-col-reverse justify-end gap-1 ${
            index > 0 ? 'border-l border-qa-border pl-5' : 'pr-5'
          }`}
        >
          <dt
            className="text-sm leading-5 text-qa-secondary"
            style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', minWidth: 0 }}
          >
            {item.label}
          </dt>
          <dd className="m-0 text-2xl font-bold leading-8 text-qa-text">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetailField({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`min-w-0 ${wide ? '@lg:col-span-2' : ''}`}>
      <h4 className="m-0 text-sm font-semibold text-qa-text">{title}</h4>
      <div className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-qa-text">{children}</div>
    </div>
  );
}

function MeetingNoteDetail({ note, id }: { note: MeetingNote; id: string }) {
  return (
    <div
      id={id}
      className="mt-3 grid gap-4 border-l-2 border-qa-accent pl-4 @lg:grid-cols-2"
    >
      <DetailField title="Participantes:">
        {note.participants || 'Sin participantes registrados.'}
      </DetailField>
      <DetailField title="Fecha y hora:">
        {note.date} {note.time ? `a las ${note.time}` : ''}
      </DetailField>
      <DetailField title="Notas:" wide>
        {hasMeaningfulEvidenceContent(note.notes) ? (
          <div
            className="qa-rich-text-content whitespace-normal"
            dangerouslySetInnerHTML={{ __html: normalizeEvidenceHtml(note.notes) }}
          />
        ) : (
          'Sin notas registradas.'
        )}
      </DetailField>
      {note.aiSummary ? (
        <DetailField title="Resumen IA:" wide>
          {note.aiSummary}
        </DetailField>
      ) : null}
      {note.aiDecisions ? <DetailField title="Decisiones:">{note.aiDecisions}</DetailField> : null}
      {note.aiActions ? <DetailField title="Acciones:">{note.aiActions}</DetailField> : null}
      {note.aiNextSteps ? (
        <DetailField title="Próximos pasos:" wide>
          {note.aiNextSteps}
        </DetailField>
      ) : null}
    </div>
  );
}

type MeetingNotesListProps = {
  /** Minutas ya filtradas y ordenadas de la más reciente a la más antigua. */
  notes: MeetingNote[];
  totalNotes: number;
  participants: number;
  latestDate?: string | null;
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  filterDate: string | null;
  onFilterDateChange: (value: string | null) => void;
  onClearFilters: () => void;
  canEdit: boolean;
  onEdit: (note: MeetingNote) => void;
  /** Si se pasa (y `canEdit`), pinta junto a «Editar» la acción de eliminar de cada minuta. */
  renderDeleteAction?: (note: MeetingNote) => React.ReactNode;
};

export function MeetingNotesList({
  notes,
  totalNotes,
  participants,
  latestDate,
  searchTerm,
  onSearchTermChange,
  filterDate,
  onFilterDateChange,
  onClearFilters,
  canEdit,
  onEdit,
  renderDeleteAction,
}: MeetingNotesListProps) {
  const [page, setPage] = useState(1);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const hasFilters = Boolean(searchTerm.trim() || filterDate);

  // Cambiar filtros devuelve a la primera página.
  useEffect(() => {
    setPage(1);
  }, [searchTerm, filterDate]);

  const lastPage = Math.max(1, Math.ceil(notes.length / MEETING_NOTES_PAGE_SIZE));
  const currentPage = Math.min(page, lastPage);
  const pageNotes = notes.slice(
    (currentPage - 1) * MEETING_NOTES_PAGE_SIZE,
    currentPage * MEETING_NOTES_PAGE_SIZE,
  );

  const toggleExpanded = (id: string) =>
    setExpandedIds(previous =>
      previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id],
    );

  return (
    <div className="@container flex flex-col">
      <div className="min-w-0">
        <p className="m-0 text-qa-secondary">Seguimiento de conversaciones y acuerdos</p>
        {latestDate ? (
          <p className="m-0 mt-1 text-sm text-qa-secondary">
            Última minuta: {dayjs(latestDate).format('DD MMM YYYY')}
          </p>
        ) : null}
      </div>

      <div className="mt-4 border-y border-qa-border">
        <MeetingNotesSummary notes={totalNotes} participants={participants} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Input
          allowClear
          size="large"
          value={searchTerm}
          onChange={event => onSearchTermChange(event.target.value)}
          prefix={<SearchOutlined className="text-qa-muted" />}
          placeholder="Buscar por título o palabras dentro de la nota"
          className="!h-11 min-w-0 basis-full rounded-xl @[640px]:flex-1 @[640px]:basis-0"
        />
        <DatePicker
          allowClear
          size="large"
          value={filterDate ? dayjs(filterDate) : null}
          onChange={value => onFilterDateChange(value ? value.format('YYYY-MM-DD') : null)}
          format="DD/MM/YYYY"
          placeholder="Filtrar por fecha"
          className="!h-11 min-w-0 flex-1 rounded-xl @[640px]:w-[200px] @[640px]:flex-none"
        />
        <Button size="large" onClick={onClearFilters} className="!h-11 shrink-0 rounded-xl px-4 font-semibold">
          Limpiar
        </Button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 text-sm text-qa-secondary">
        <span>
          {notes.length} resultado{notes.length === 1 ? '' : 's'}
        </span>
        {hasFilters ? <span>Filtros aplicados</span> : null}
      </div>

      {notes.length > 0 ? (
        <>
          <ul className="m-0 mt-2 list-none divide-y divide-qa-border border-t border-qa-border p-0">
            {pageNotes.map(note => {
              const expanded = expandedIds.includes(note.id);
              const detailId = `meeting-note-detail-${note.id}`;
              return (
                <li key={note.id} className="min-w-0 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        style={{
                          color: qaPalette.primary,
                          backgroundColor: softSurface(qaPalette.primary),
                        }}
                      >
                        General
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-qa-secondary">
                        <TeamOutlined aria-hidden="true" />
                        {getMeetingParticipantCountLabel(note.participants)}
                      </span>
                    </div>
                    {canEdit ? (
                      <div className="flex shrink-0 items-center">
                        <Button
                          type="text"
                          icon={<EditOutlined />}
                          aria-label="Editar minuta"
                          onClick={() => onEdit(note)}
                          className="!h-11 !w-11 shrink-0 rounded-xl !p-0 text-qa-secondary"
                        />
                        {renderDeleteAction?.(note)}
                      </div>
                    ) : null}
                  </div>

                  <h3 className="m-0 mt-1 break-words text-base font-semibold leading-6 text-qa-text">
                    {highlightSearchMatch(
                      note.title || `Minuta del ${formatMeetingNoteDate(note.date)}`,
                      searchTerm,
                    )}
                  </h3>

                  <p className="m-0 mt-1 flex items-center gap-2 text-sm text-qa-secondary">
                    <ClockCircleOutlined aria-hidden="true" />
                    <span>
                      {formatMeetingNoteDate(note.date)} · {note.time || 'Sin hora'}
                    </span>
                  </p>

                  <Tooltip
                    placement="bottomLeft"
                    mouseEnterDelay={0.2}
                    classNames={{ root: 'max-w-[min(360px,90vw)]' }}
                    title={
                      <div className="whitespace-pre-wrap text-sm leading-6">
                        {stripHtmlToText(note.notes) || 'Sin notas registradas.'}
                      </div>
                    }
                  >
                    <Paragraph
                      className="!mb-0 mt-2 cursor-help text-sm leading-6 text-qa-text"
                      ellipsis={{ rows: 3, expandable: false }}
                    >
                      {highlightSearchMatch(getMeetingPreview(note.notes), searchTerm)}
                    </Paragraph>
                  </Tooltip>

                  <Button
                    type="text"
                    aria-expanded={expanded}
                    aria-controls={detailId}
                    aria-label={expanded ? 'Ocultar detalle de la minuta' : 'Ver detalle de la minuta'}
                    icon={expanded ? <MinusOutlined /> : <PlusOutlined />}
                    onClick={() => toggleExpanded(note.id)}
                    className="!-ml-3 mt-1 !h-11 rounded-xl px-3 font-semibold text-qa-primary"
                  >
                    {expanded ? 'Ocultar detalle' : 'Ver detalle'}
                  </Button>

                  {expanded ? <MeetingNoteDetail note={note} id={detailId} /> : null}
                </li>
              );
            })}
          </ul>

          <div className="flex justify-end border-t border-qa-border pt-4">
            <Pagination
              size="small"
              current={currentPage}
              pageSize={MEETING_NOTES_PAGE_SIZE}
              total={notes.length}
              showSizeChanger={false}
              showTotal={total => `${total} minuta${total === 1 ? '' : 's'}`}
              onChange={setPage}
            />
          </div>
        </>
      ) : (
        <BugitoEmpty
          pose={hasFilters ? 'explorando' : 'dormido'}
          className="mt-6"
          description={
            hasFilters
              ? 'No encontramos minutas con esos filtros.'
              : 'No hay minutas registradas todavía.'
          }
        />
      )}
    </div>
  );
}
