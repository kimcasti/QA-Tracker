import type {ExploratoryNote} from '../../../src/modules/test-runs/types/exploratory';
import {NOTE_TYPES} from '../../../src/modules/test-runs/components/exploratoryNotebookModel';
import {t, type StringKey} from './strings';

export type NoteType = ExploratoryNote['type'];

/** Color de cada tipo de nota (las clases `tone-*` están en panel.css). */
export const NOTE_TONES: Record<NoteType, string> = {
  'Observación': 'gray',
  Bug: 'red',
  Correcto: 'green',
  Mejora: 'blue',
  Pregunta: 'purple',
};

export const NOTE_TYPE_LIST = Object.keys(NOTE_TYPES) as NoteType[];

export const noteTypeLabel = (type: NoteType): string => t(`noteType.${type}` as StringKey);

export const countImages = (html: string): number => html.match(/<img\b/gi)?.length || 0;
