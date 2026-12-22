import EditorDictation from './EditorDictation';
import EditorTableToolbar from './EditorTableToolbar';
import { TableKit } from '@tiptap/extension-table';
import { Button, Modal, Splitter, Tooltip, message } from 'antd';
import {
  BoldOutlined,
  CheckSquareOutlined,
  FileImageOutlined,
  ItalicOutlined,
  OrderedListOutlined,
  UnorderedListOutlined,
  RobotOutlined,
} from '@ant-design/icons';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { tr as translate } from '../i18n/format';
import { aiEvidenceHeading, aiEvidenceParagraph, appendEvidenceInterpretation } from '../utils/aiEvidence';
import { readFileAsDataUrl, validateInlineImageFile } from '../utils/uploadValidation';
import { createEditableImage } from './evidenceEditableImage';
import { prepareEditedImage, replaceImageSrc } from '../utils/evidenceImageEdit';
import { hasCloudinaryConfigured, uploadImageToCloudinary } from '../services/cloudinaryService';
import {
  hasMeaningfulEvidenceContent,
  normalizeEvidenceHtml,
} from '../utils/evidenceRichText';

type EvidenceRichEditorProps = {
  id?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  voiceSessionKey?: string;
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  minHeightClassName?: string;
  autoSize?: boolean;
  showMarkers?: boolean;
  showImageUpload?: boolean;
  showTables?: boolean;
  projectId?: string;
  aiContext?: string;
  aiRecordId?: string;
  /** Con `false` no se ofrece «Interpretar con IA» (el rol no puede usar IA). */
  allowAi?: boolean;
  /** Con `false` se ocultan (no se eliminan) los controles de formato y el botón Checklist. */
  showFormatting?: boolean;
  /** `inline` pinta el dictado al pie de la caja del área de texto en lugar de la barra superior. */
  dictationPlacement?: 'toolbar' | 'inline' | 'header';
  /** Con `dictationPlacement="header"`: etiqueta de la fila superior (a su derecha van el micrófono y las acciones). */
  headerLabel?: ReactNode;
  /** Controles extra en la fila del pie de la caja, a la izquierda del micrófono. */
  inlineActions?: ReactNode;
  /** Contenido del panel inferior de un divisor ajustable (texto arriba, adjunto abajo). Sin él no hay divisor. */
  inlineAttachment?: ReactNode;
  /** Avisos o regiones aria-live dentro de la caja, entre el contenido y la fila del pie. */
  inlineStatus?: ReactNode;
  /**
   * Añade a cada imagen la acción «Editar captura» (editor de capturas del widget). Por defecto `false`: el editor
   * se comporta igual que siempre. Se lee al crear el editor; no cambia en caliente.
   */
  enableImageEditing?: boolean;
  /**
   * Pide insertar una imagen (data URL) en el cursor, con el mismo criterio que al adjuntar un archivo
   * (Cloudinary si está configurado; si no, data URL). Se procesa una vez por `id`; `onHandled` avisa al terminar,
   * con éxito o no, para que quien lo pidió limpie la solicitud. Opcional: sin él el editor no cambia.
   */
  imageRequest?: { id: number; dataUrl: string; onHandled?: () => void } | null;
};

function dataUrlToFile(dataUrl: string): File | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const extension = match[1] === 'image/jpeg' ? 'jpg' : match[1].slice(6);
  return new File([bytes], `captura.${extension}`, { type: match[1] });
}

const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const VERIFIED_EMOJI = '\u2705';
const WARNING_EMOJI = '\u26A0\uFE0F';
const ERROR_EMOJI = '\u274C';

function extractAcceptedImageFiles(files?: FileList | null) {
  return Array.from(files || []).filter(file => ACCEPTED_IMAGE_TYPES.includes(file.type));
}

async function resolveImageSource(file: File) {
  if (!validateInlineImageFile(file)) {
    throw new Error('INVALID_IMAGE');
  }

  if (hasCloudinaryConfigured()) {
    const uploaded = await uploadImageToCloudinary(file);
    return uploaded.url;
  }

  return readFileAsDataUrl(file);
}

async function insertImagesIntoEditor(
  currentEditor: NonNullable<ReturnType<typeof useEditor>>,
  files: File[],
  insertAt?: number,
) {
  let currentPosition = insertAt;

  for (const file of files) {
    try {
      const src = await resolveImageSource(file);

      if (typeof currentPosition === 'number') {
        currentEditor
          .chain()
          .focus()
          .insertContentAt(currentPosition, {
            type: 'image',
            attrs: { src },
          })
          .run();
        currentPosition += 1;
        continue;
      }

      currentEditor.chain().focus().setImage({ src }).run();
    } catch (error) {
      if ((error as Error)?.message !== 'INVALID_IMAGE') {
        console.error('Error inserting image into editor:', error);
        message.error(translate('execution.evidence.imageAttachFailed'));
      }
    }
  }
}

export default function EvidenceRichEditor({
  id,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  voiceSessionKey,
  value,
  onChange,
  disabled = false,
  placeholder: placeholderProp,
  minHeightClassName = 'min-h-[180px]',
  autoSize = false,
  showMarkers = true,
  showImageUpload = true,
  showTables = false,
  projectId,
  aiContext,
  aiRecordId,
  allowAi = true,
  showFormatting = true,
  dictationPlacement = 'toolbar',
  headerLabel,
  inlineActions,
  inlineAttachment,
  inlineStatus,
  enableImageEditing = false,
  imageRequest,
}: EvidenceRichEditorProps) {
  const { t } = useTranslation();
  const placeholder = placeholderProp ?? t('execution.evidence.placeholder');
  const [interpreting, setInterpreting] = useState(false);
  const [suggestion, setSuggestion] = useState('');
  const requestId = useRef(0);
  const sourceHtml = useRef('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const voiceScopeRef = useRef<HTMLDivElement>(null);
  const normalizedValue = useMemo(() => normalizeEvidenceHtml(value), [value]);
  const editImageRef = useRef<(pos: number, trigger: HTMLButtonElement) => void>(() => undefined);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
      }),
      Placeholder.configure({
        placeholder,
      }),
      TaskList,
      TableKit.configure({ table: { resizable: false } }),
      TaskItem.configure({
        a11y: { checkboxLabel: node => t('execution.evidence.taskCheckbox', { text: node.textContent || t('execution.evidence.newTask') }) },
      }),
      (enableImageEditing
        ? createEditableImage({ onEdit: (pos, trigger) => editImageRef.current(pos, trigger) })
        : Image
      ).configure({
        inline: false,
        allowBase64: true,
      }),
    ],
    content: normalizedValue,
    onUpdate: ({ editor: currentEditor }) => {
      onChange?.(currentEditor.getHTML());
    },
    editorProps: {
      handlePaste: (_view, event) => {
        if (disabled) {
          return true;
        }

        const files = extractAcceptedImageFiles(event.clipboardData?.files);
        if (!files.length || !editor) {
          return false;
        }

        event.preventDefault();
        void insertImagesIntoEditor(editor, files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (disabled) {
          return true;
        }

        if (moved) {
          return false;
        }

        const files = extractAcceptedImageFiles(event.dataTransfer?.files);
        if (!files.length || !editor) {
          return false;
        }

        event.preventDefault();

        const position = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        })?.pos;

        void insertImagesIntoEditor(editor, files, position);
        return true;
      },
    },
  });

  const editingImage = useRef(false);
  editImageRef.current = (pos, trigger) => {
    if (!editor || disabled || !editor.isEditable || editingImage.current) return;
    const node = editor.state.doc.nodeAt(pos);
    if (node?.type.name !== 'image') return;
    const originalSrc = String(node.attrs.src || '');
    editingImage.current = true;
    trigger.setAttribute('aria-busy', 'true');
    // La posición se sigue mientras se edita: la imagen editada es siempre ESA, aunque la nota cambie.
    let current = pos;
    const track = ({ transaction }: { transaction: { mapping: { map: (value: number) => number } } }) => {
      current = transaction.mapping.map(current);
    };
    editor.on('transaction', track);
    void (async () => {
      try {
        const { openEvidenceImageEditor } = await import('./EvidenceImageEditorHost');
        await openEvidenceImageEditor({
          src: originalSrc,
          commit: async result => {
            const nextSrc = await prepareEditedImage(result, resolveImageSource);
            if (editor.isDestroyed || !editor.isEditable || !nextSrc) throw new Error('IMAGE_EDIT_ABORTED');
            const tr = replaceImageSrc(editor.state, current, originalSrc, nextSrc);
            if (!tr) throw new Error('IMAGE_CHANGED');
            editor.view.dispatch(tr);
          },
        });
      } catch (error) {
        console.error('Error editing evidence image:', error);
      } finally {
        editor.off('transaction', track);
        editingImage.current = false;
        trigger.removeAttribute('aria-busy');
        if (!editor.isDestroyed) {
          // El nodo se vuelve a crear al cambiar su `src`: el foco vuelve al botón de la imagen editada.
          const dom = editor.view.nodeDOM(current) as HTMLElement | null;
          const next = dom?.querySelector?.<HTMLButtonElement>('button.qa-evidence-image-edit');
          if (next) next.focus();
          else if (trigger.isConnected) trigger.focus();
          else editor.commands.focus();
        }
      }
    })();
  };

  const handledImageRequest = useRef(0);
  useEffect(() => {
    if (!imageRequest || !editor || imageRequest.id === handledImageRequest.current) return;
    handledImageRequest.current = imageRequest.id;
    const file = disabled ? null : dataUrlToFile(imageRequest.dataUrl);
    void (async () => {
      try {
        if (file) await insertImagesIntoEditor(editor, [file]);
      } finally {
        imageRequest.onHandled?.();
      }
    })();
  }, [imageRequest, editor, disabled]);

  const checklistActive = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => currentEditor?.isActive('taskList') ?? false,
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled, false);
  }, [disabled, editor]);

  useEffect(() => {
    if (!editor) return;
    editor.setOptions({ editorProps: { ...editor.options.editorProps, attributes: {
      role: 'textbox', 'aria-multiline': 'true',
      ...(id ? { id } : {}),
      ...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
      ...(ariaDescribedBy ? { 'aria-describedby': ariaDescribedBy } : {}),
      'aria-invalid': String(Boolean(ariaInvalid)),
      'aria-disabled': String(disabled),
    } } });
  }, [editor, id, ariaLabel, ariaDescribedBy, ariaInvalid, disabled]);

  useEffect(() => {
    if (!editor) return;

    const currentHtml = editor.getHTML();
    if (currentHtml === normalizedValue) return;

    if (!normalizedValue && !hasMeaningfulEvidenceContent(currentHtml)) return;

    editor.commands.setContent(normalizedValue || '<p></p>', { emitUpdate: false });
  }, [editor, normalizedValue]);

  useEffect(() => {
    requestId.current += 1;
    setInterpreting(false);
    setSuggestion('');
    return () => { requestId.current += 1; };
  }, [editor, projectId, aiContext, aiRecordId]);

  const interpretError = async () => {
    if (!editor || disabled || !projectId || interpreting) return;
    const notes = editor.getText({ blockSeparator: '\n' }).trim();
    if (!notes) {
      message.info(t('execution.evidence.pasteErrorFirst'));
      return;
    }
    if (notes.length > 20000) {
      message.warning(t('execution.evidence.notesTooLong'));
      return;
    }
    const id = ++requestId.current;
    const html = editor.getHTML();
    let hasEvidence = false;
    editor.state.doc.descendants(node => { if (node.type.name === 'image') hasEvidence = true; });
    setInterpreting(true);
    try {
      const { interpretExecutionEvidenceWithAI } = await import('../services/geminiService');
      const result = await interpretExecutionEvidenceWithAI({
        projectId, notes, context: aiContext?.slice(0, 4000), hasEvidence,
      });
      if (id !== requestId.current || editor.isDestroyed) return;
      if (editor.getHTML() !== html) {
        message.info(t('execution.evidence.notesChangedDuringAnalysis'));
        return;
      }
      if (!result?.paragraph?.trim()) throw new Error(t('execution.evidence.noInterpretation'));
      sourceHtml.current = html;
      setSuggestion(result.paragraph);
    } catch (error) {
      if (id === requestId.current) {
        message.error(error instanceof Error ? error.message : t('execution.evidence.interpretFailed'));
      }
    } finally {
      if (id === requestId.current) setInterpreting(false);
    }
  };

  const applySuggestion = () => {
    if (!editor || disabled || !suggestion) return;
    if (editor.getHTML() !== sourceHtml.current) {
      message.info(t('execution.evidence.notesChanged'));
      setSuggestion('');
      return;
    }
    const document = appendEvidenceInterpretation(editor.getJSON(), suggestion);
    // Mismo tope que se exige para interpretar (20000 caracteres de notas).
    const result = editor.schema.nodeFromJSON(document);
    if (result.textBetween(0, result.content.size, '\n').length > 20000) {
      message.warning(t('execution.evidence.interpretationTooLong'));
      return;
    }
    editor.chain().focus().setContent(document.content || []).focus('end').run();
    setSuggestion('');
  };

  const insertEmoji = (emoji: string) => {
    if (!editor || disabled) return;
    editor.chain().focus().insertContent(`${emoji} `).run();
  };

  const toggleBold = () => {
    if (!editor || disabled) return;
    editor.chain().focus().toggleBold().run();
  };

  const toggleItalic = () => {
    if (!editor || disabled) return;
    editor.chain().focus().toggleItalic().run();
  };

  const toggleBulletList = () => {
    if (!editor || disabled) return;
    editor.chain().focus().toggleBulletList().run();
  };

  const toggleOrderedList = () => {
    if (!editor || disabled) return;
    editor.chain().focus().toggleOrderedList().run();
  };

  const openFilePicker = () => {
    if (disabled) return;
    fileInputRef.current?.click();
  };

  const handleFileSelection = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !editor) return;

    await insertImagesIntoEditor(editor, [file]);
  };

  const inlineDictation = dictationPlacement === 'inline';
  const headerMode = dictationPlacement === 'header';
  const splitMode = Boolean(inlineAttachment);
  // Única instancia de dictado: va en la barra superior o al pie de la caja de texto, nunca en ambos.
  const dictation = (
    <EditorDictation editor={editor} disabled={disabled} scopeRef={voiceScopeRef}
      align={inlineDictation ? 'end' : undefined}
      sessionKey={`${(voiceSessionKey ?? aiRecordId) || ''}:${normalizedValue !== editor?.getHTML() ? normalizedValue : 'synced'}`} />
  );
  const showToolbarBox = !(inlineDictation || headerMode) || showFormatting || showTables || showImageUpload
    || Boolean(projectId) || showMarkers;

  return (
    <div ref={voiceScopeRef} className="space-y-3">
      {headerMode && (
        // Fila propia sobre la caja: etiqueta + micrófono + acciones. Conserva su altura aunque el dictado no se pinte.
        <div className="-mb-1 flex min-h-8 min-w-0 flex-wrap items-center gap-2">
          {headerLabel}
          {dictation}
          {inlineActions}
        </div>
      )}
      {showToolbarBox && (
      <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
        <div className="flex flex-wrap items-center justify-start gap-2">
          {!inlineDictation && !headerMode && dictation}
          {showFormatting && (
          <div role="group" aria-label={t('execution.evidence.textFormat')} className="flex flex-wrap items-center gap-1">
            {[
              { label: t('execution.evidence.bold'), name: 'bold', icon: <BoldOutlined />, action: toggleBold },
              { label: t('execution.evidence.italic'), name: 'italic', icon: <ItalicOutlined />, action: toggleItalic },
              { label: t('execution.evidence.bullets'), name: 'bulletList', icon: <UnorderedListOutlined />, action: toggleBulletList },
              { label: t('execution.evidence.numbering'), name: 'orderedList', icon: <OrderedListOutlined />, action: toggleOrderedList },
            ].map(({ label, name, icon, action }) => (
              <Tooltip key={name} title={label}>
                <Button
                  aria-label={label}
                  aria-pressed={Boolean(editor?.isActive(name))}
                  type={editor?.isActive(name) ? 'primary' : 'text'}
                  icon={icon}
                  onClick={action}
                  onMouseDown={event => event.preventDefault()}
                  disabled={disabled || !editor}
                />
              </Tooltip>
            ))}
          </div>
          )}
          {showFormatting && (
          <Button
            aria-label={t('execution.evidence.checklist')}
            aria-pressed={Boolean(checklistActive)}
            type={checklistActive ? 'primary' : 'default'}
            icon={<CheckSquareOutlined />}
            onMouseDown={event => event.preventDefault()}
            onClick={() => editor?.chain().focus().toggleTaskList().run()}
            disabled={disabled || !editor}
          >
            {t('execution.evidence.checklist')}
          </Button>
          )}
          {showTables && <EditorTableToolbar editor={editor} disabled={disabled} />}
          {showImageUpload && (
            <Button
              icon={<FileImageOutlined />}
              onClick={openFilePicker}
              disabled={disabled || !editor}
            >
              {t('execution.evidence.uploadImage')}
            </Button>
          )}
          {projectId && allowAi && (
            <Tooltip title={t('execution.evidence.interpretErrorWithAi')}>
              <Button
                size="small"
                aria-label={t('execution.evidence.interpretErrorWithAi')}
                icon={<RobotOutlined />}
                loading={interpreting}
                disabled={disabled || !editor}
                onClick={() => { void interpretError(); }}
              >
                {t('execution.evidence.interpretWithAi')}
              </Button>
            </Tooltip>
          )}
        </div>

        {showMarkers && (
          <div className="mt-3 border-t border-slate-200 pt-3">
            <span className="mb-2 block text-xs font-medium text-slate-500">{t('execution.evidence.insertMarker')}</span>
            <div role="group" aria-label={t('execution.evidence.insertMarkerGroup')} className="flex flex-wrap gap-2">
              <Button
                color="green"
                variant="filled"
                onClick={() => insertEmoji(VERIFIED_EMOJI)}
                disabled={disabled || !editor}
              >
                {VERIFIED_EMOJI} {t('execution.evidence.markerVerified')}
              </Button>
              <Button
                color="orange"
                variant="filled"
                onClick={() => insertEmoji(WARNING_EMOJI)}
                disabled={disabled || !editor}
              >
                {WARNING_EMOJI} {t('execution.evidence.markerWarning')}
              </Button>
              <Button
                color="danger"
                variant="filled"
                onClick={() => insertEmoji(ERROR_EMOJI)}
                disabled={disabled || !editor}
              >
                {ERROR_EMOJI} {t('execution.evidence.markerError')}
              </Button>
            </div>
          </div>
        )}

      </div>
      )}

      <div
        className={`${autoSize ? '' : minHeightClassName} rounded-xl border px-3 py-3 transition ${
          disabled ? 'border-slate-200 bg-slate-50' : 'border-sky-200 bg-white'
        }`}
      >
        {splitMode ? (
          // Mismo `editor` que en modo normal: al remontar EditorContent se conserva texto e historial.
          <Splitter orientation="vertical" className="evidence-split"
            style={{ height: 'clamp(260px, 45vh, 420px)' }}
            draggerIcon={<span aria-hidden="true" className="evidence-split-grip" />}>
            <Splitter.Panel defaultSize="35%" min={64}>
              <div className="h-full cursor-text overflow-y-auto"
                onClick={event => {
                  if (!disabled && !(event.target as HTMLElement).closest('.ProseMirror')) editor?.commands.focus('end');
                }}>
                <EditorContent editor={editor} className="evidence-rich-editor evidence-rich-editor-split qa-rich-text-content" />
              </div>
            </Splitter.Panel>
            <Splitter.Panel min={96}>
              <div className="h-full min-h-0 pt-2">{inlineAttachment}</div>
            </Splitter.Panel>
          </Splitter>
        ) : (
          <EditorContent editor={editor} className={`evidence-rich-editor qa-rich-text-content${autoSize ? ' evidence-rich-editor-auto-size' : ''}`} />
        )}
        {inlineStatus}
        {!headerMode && (inlineDictation || inlineActions) && (
          // Fila propia al pie de la caja; reserva la altura del botón aunque el dictado no se pinte.
          <div className="mt-2 flex min-h-6 min-w-0 flex-wrap items-center justify-end gap-2">
            {inlineActions}
            {inlineDictation && dictation}
          </div>
        )}
      </div>

      <Modal
        title={t('execution.evidence.interpretationTitle')}
        open={Boolean(suggestion)}
        onCancel={() => setSuggestion('')}
        onOk={applySuggestion}
        okText={t('execution.evidence.applyToNotes')}
        cancelText={t('execution.evidence.cancel')}
        okButtonProps={{ disabled }}
      >
        <p className="mb-4 text-sm text-slate-500">
          {t('execution.evidence.reviewHint', { heading: aiEvidenceHeading() })}
        </p>
        <p className="whitespace-pre-wrap break-words text-sm leading-6">
          {aiEvidenceParagraph(suggestion).content?.map((node, index) =>
            node.marks?.[0]?.type === 'bold' ? <strong key={index}>{node.text}</strong>
              : node.marks?.[0]?.type === 'code' ? <code key={index}>{node.text}</code>
                : <span key={index}>{node.text}</span>,
          )}
        </p>
      </Modal>

      {showImageUpload && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(',')}
            hidden
            aria-hidden="true"
            tabIndex={-1}
            className="hidden"
            style={{ display: 'none' }}
            onChange={event => {
              void handleFileSelection(event);
            }}
          />

          <p className="text-[11px] text-slate-500">
            {t('execution.evidence.formatHint')}
          </p>
        </>
      )}
    </div>
  );
}
