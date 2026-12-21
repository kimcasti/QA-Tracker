import EditorDictation from './EditorDictation';
import { Button } from 'antd';
import {
  BoldOutlined,
  ItalicOutlined,
  OrderedListOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizeEvidenceHtml } from '../utils/evidenceRichText';

type BasicRichTextEditorProps = {
  voiceSessionKey?: string;
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  minHeightClassName?: string;
  className?: string;
};

type ToolbarButtonProps = {
  active?: boolean;
  disabled?: boolean;
  icon: ReactNode;
  onClick: () => void;
};

function ToolbarButton({ active = false, disabled = false, icon, onClick }: ToolbarButtonProps) {
  return (
    <Button
      type={active ? 'primary' : 'default'}
      size="small"
      className="rounded-lg"
      disabled={disabled}
      onMouseDown={event => {
        event.preventDefault();
        onClick();
      }}
      icon={icon}
    />
  );
}

export default function BasicRichTextEditor({
  voiceSessionKey,
  value,
  onChange,
  disabled = false,
  placeholder: placeholderProp,
  minHeightClassName = 'min-h-[120px]',
  className,
}: BasicRichTextEditorProps) {
  const { t } = useTranslation();
  const placeholder = placeholderProp ?? t('execution.editor.basicPlaceholder');
  const voiceScopeRef = useRef<HTMLDivElement>(null);
  const normalizedValue = useMemo(() => normalizeEvidenceHtml(value), [value]);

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
    ],
    content: normalizedValue,
    onUpdate: ({ editor: currentEditor }) => {
      onChange?.(currentEditor.getHTML());
    },
  });

  useEffect(() => {
    if (!editor) return;
    // Cambiar si es editable no es un cambio de contenido: no debe emitir onUpdate/onChange.
    editor.setEditable(!disabled, false);
  }, [disabled, editor]);

  useEffect(() => {
    if (!editor) return;
    if (editor.getHTML() === normalizedValue) return;

    // Sincronización externa del valor: no debe emitir onUpdate/onChange (tiptap v3).
    editor.commands.setContent(normalizedValue || '<p></p>', { emitUpdate: false });
  }, [editor, normalizedValue]);

  return (
    <div ref={voiceScopeRef} className={`space-y-2 ${className || ''}`.trim()}>
      <div className="flex flex-wrap gap-2">
        <EditorDictation editor={editor} disabled={disabled} scopeRef={voiceScopeRef}
          sessionKey={`${voiceSessionKey || ''}:${normalizedValue !== editor?.getHTML() ? normalizedValue : 'synced'}`} />
        <ToolbarButton
          icon={<BoldOutlined />}
          active={Boolean(editor?.isActive('bold'))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        />
        <ToolbarButton
          icon={<ItalicOutlined />}
          active={Boolean(editor?.isActive('italic'))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        />
        <ToolbarButton
          icon={<UnorderedListOutlined />}
          active={Boolean(editor?.isActive('bulletList'))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        />
        <ToolbarButton
          icon={<OrderedListOutlined />}
          active={Boolean(editor?.isActive('orderedList'))}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        />
      </div>

      <div
        className={`rounded-xl border px-3 py-3 transition ${
          disabled ? 'border-slate-200 bg-slate-50' : 'border-sky-200 bg-white'
        } ${minHeightClassName}`}
      >
        <EditorContent editor={editor} className="qa-basic-rich-editor qa-rich-text-content" />
      </div>
    </div>
  );
}
