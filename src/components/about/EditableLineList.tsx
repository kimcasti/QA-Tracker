import { useContext, useRef, useState } from 'react';
import type { ClipboardEvent, KeyboardEvent } from 'react';
import { Button, Input, message } from 'antd';
import { useTranslation } from 'react-i18next';
import DisabledContext from 'antd/es/config-provider/DisabledContext';
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import VoiceTextArea from '../VoiceTextArea';
import { mergeContextLines, normalizeContextLine, parseContextLines } from './projectContextLines';

export interface EditableLineListProps {
  id?: string;
  value?: string[];
  onChange?: (next: string[]) => void;
  maxItems?: number;
  maxLength?: number;
  addPlaceholder?: string;
  emptyText: string;
  itemName: string;
  voiceSessionKey?: string;
  disabled?: boolean;
  'aria-labelledby'?: string;
}

interface Row {
  id: number;
  text: string;
}

const EMPTY: string[] = [];
const iconButtonClass = '!h-11 !w-11 sm:!h-8 sm:!w-8 !text-qa-secondary';

function sameLines(rows: Row[], lines: string[]) {
  return rows.length === lines.length && rows.every((row, index) => row.text === lines[index]);
}

export default function EditableLineList({
  id, value, onChange, maxItems, maxLength, addPlaceholder, emptyText, itemName,
  voiceSessionKey, disabled, 'aria-labelledby': labelledBy,
}: EditableLineListProps) {
  const { t } = useTranslation();
  const inheritedDisabled = useContext(DisabledContext);
  const isDisabled = disabled ?? inheritedDisabled;
  const lines = value ?? EMPTY;

  const nextId = useRef(0);
  const lastEmitted = useRef<string[] | null>(null);
  const makeRows = (texts: string[]): Row[] => texts.map(text => ({ id: nextId.current++, text }));
  const [rows, setRows] = useState<Row[]>(() => makeRows(lines));
  const [draft, setDraft] = useState('');

  // Sincroniza desde `value` solo cuando difiere de lo último emitido o de lo mostrado.
  let currentRows = rows;
  if (value !== lastEmitted.current && !sameLines(rows, lines)) {
    currentRows = makeRows(lines);
    setRows(currentRows);
  }
  lastEmitted.current = value ?? null;

  const emit = (next: Row[]) => {
    const texts = next.map(row => row.text);
    lastEmitted.current = texts;
    setRows(next);
    onChange?.(texts);
  };

  const full = maxItems !== undefined && currentRows.length >= maxItems;
  const label = itemName.charAt(0).toUpperCase() + itemName.slice(1);

  const addLines = (incoming: string[]) => {
    const result = mergeContextLines(
      currentRows.map(row => row.text).filter(Boolean),
      maxLength ? incoming.map(line => line.slice(0, maxLength)) : incoming,
      maxItems,
    );
    if (result.added > 0) {
      const kept = currentRows.filter(row => row.text);
      emit([...kept, ...makeRows(result.lines.slice(kept.length))]);
    }
    const notes: string[] = [];
    if (result.duplicates > 0) {
      notes.push(t('project.about.lines.duplicates', { count: result.duplicates }));
    }
    if (result.overflow > 0) {
      notes.push(t('project.about.lines.overflow', { count: result.overflow, max: maxItems }));
    }
    if (result.added > 1 || notes.length > 0) {
      const head = result.added > 0
        ? t('project.about.lines.added', { count: result.added })
        : t('project.about.lines.none_added');
      message.info(notes.length ? `${head}; ${notes.join('; ')}` : head);
    }
    return result.added;
  };

  const handleAdd = () => {
    const incoming = parseContextLines(draft);
    if (!incoming.length || full) return;
    addLines(incoming);
    setDraft('');
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = event.clipboardData.getData('text');
    if (!/[\r\n]/.test(text) || full) return;
    const incoming = parseContextLines(text);
    if (!incoming.length) return;
    event.preventDefault();
    addLines(incoming);
  };

  const handleAddKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    handleAdd();
  };

  const updateRow = (rowId: number, text: string) => {
    emit(currentRows.map(row => (row.id === rowId ? { ...row, text } : row)));
  };

  const finishRow = (rowId: number) => {
    const next = currentRows
      .map(row => (row.id === rowId ? { ...row, text: normalizeContextLine(row.text) } : row))
      .filter(row => row.id !== rowId || row.text !== '');
    if (next.length !== currentRows.length || next.some((row, index) => row.text !== currentRows[index].text)) {
      emit(next);
    }
  };

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= currentRows.length) return;
    const next = [...currentRows];
    [next[index], next[target]] = [next[target], next[index]];
    emit(next);
  };

  const remove = (rowId: number) => emit(currentRows.filter(row => row.id !== rowId));

  return (
    <div id={id} className="min-w-0 space-y-3">
      {currentRows.length === 0 ? (
        <p className="m-0 rounded-lg border border-dashed border-qa-border px-3 py-3 text-sm text-qa-secondary">
          {emptyText}
        </p>
      ) : (
        <ol aria-labelledby={labelledBy} className="m-0 list-none space-y-2 p-0">
          {currentRows.map((row, index) => (
            <li key={row.id}
              className="flex flex-wrap items-start gap-x-2 gap-y-1 rounded-lg border border-qa-border bg-qa-card p-2 focus-within:border-qa-primary">
              <span aria-hidden="true"
                className="w-6 shrink-0 pt-1 text-right text-sm tabular-nums text-qa-secondary">
                {index + 1}
              </span>
              {isDisabled ? (
                <span className="min-w-0 flex-1 basis-48 whitespace-pre-wrap break-words pt-1 text-qa-text">
                  {row.text}
                </span>
              ) : (
                <>
                  <Input.TextArea
                    className="min-w-0 flex-1 basis-48"
                    value={row.text}
                    variant="borderless"
                    autoSize={{ minRows: 1 }}
                    maxLength={maxLength}
                    aria-label={`${label} ${index + 1}`}
                    onChange={event => updateRow(row.id, event.target.value.replace(/[\r\n]+/g, ' '))}
                    onBlur={() => finishRow(row.id)}
                    onKeyDown={event => {
                      if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                      event.preventDefault();
                      event.currentTarget.blur();
                    }}
                  />
                  <div className="flex shrink-0 items-center">
                    <Button type="text" className={iconButtonClass} icon={<ArrowUpOutlined />}
                      aria-label={t('project.about.lines.move_up', { item: itemName, number: index + 1 })}
                      disabled={index === 0} onClick={() => move(index, -1)} />
                    <Button type="text" className={iconButtonClass} icon={<ArrowDownOutlined />}
                      aria-label={t('project.about.lines.move_down', { item: itemName, number: index + 1 })}
                      disabled={index === currentRows.length - 1} onClick={() => move(index, 1)} />
                    <Button type="text" danger className="!h-11 !w-11 sm:!h-8 sm:!w-8" icon={<DeleteOutlined />}
                      aria-label={t('project.about.lines.remove', { item: itemName, number: index + 1 })} onClick={() => remove(row.id)} />
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      )}

      {isDisabled ? null : (
        <div className="space-y-1">
          <div className="flex flex-wrap items-start gap-2">
            <div className="min-w-0 flex-1 basis-48">
              <VoiceTextArea
                value={draft}
                onChange={event => setDraft(event.target.value)}
                onKeyDown={handleAddKeyDown}
                onPaste={handlePaste}
                autoSize={{ minRows: 1, maxRows: 4 }}
                maxLength={maxLength}
                placeholder={addPlaceholder}
                aria-label={t('project.about.lines.add_item', { item: itemName })}
                disabled={full}
                voiceSessionKey={voiceSessionKey}
              />
            </div>
            <Button type="primary" icon={<PlusOutlined />} className="!h-11 sm:!h-8"
              disabled={full || !draft.trim()} onClick={handleAdd}>
              {t('project.about.lines.add')}
            </Button>
          </div>
          {full ? (
            <p className="m-0 text-sm text-qa-secondary">
              {t('project.about.lines.limit_reached', { max: maxItems })}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
