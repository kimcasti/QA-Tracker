import Image from '@tiptap/extension-image';
import i18n from 'i18next';

/**
 * Imagen de las notas con la acción «Editar captura». Solo cambia la vista de edición (node view): el HTML que
 * emite el editor (`renderHTML`/`getHTML`) es el de `Image` sin cambios y el botón nunca llega al documento.
 */

const LABELS = { es: 'Editar captura', en: 'Edit screenshot' } as const;

export function editImageLabel() {
  return String(i18n.language || '').toLowerCase().startsWith('en') ? LABELS.en : LABELS.es;
}

const PENCIL =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
  '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

type Options = {
  /** `pos` es la posición actual de la imagen en el documento. */
  onEdit: (pos: number, trigger: HTMLButtonElement) => void;
};

export function createEditableImage({ onEdit }: Options) {
  return Image.extend({
    addNodeView() {
      return ({ node, getPos, editor }) => {
        const dom = document.createElement('div');
        dom.className = 'qa-evidence-image';

        const img = document.createElement('img');
        for (const name of ['src', 'alt', 'title', 'width', 'height'] as const) {
          const value = node.attrs[name];
          if (value !== null && value !== undefined && value !== '') img.setAttribute(name, String(value));
        }
        dom.append(img);

        let button: HTMLButtonElement | null = null;
        const sync = () => {
          if (editor.isEditable && !button) {
            const label = editImageLabel();
            button = document.createElement('button');
            button.type = 'button';
            button.className = 'qa-evidence-image-edit';
            button.setAttribute('aria-label', label);
            button.title = label;
            button.innerHTML = PENCIL;
            button.addEventListener('click', event => {
              event.preventDefault();
              event.stopPropagation();
              const pos = getPos();
              if (typeof pos === 'number' && button) onEdit(pos, button);
            });
            dom.append(button);
          } else if (!editor.isEditable && button) {
            button.remove();
            button = null;
          }
        };
        sync();
        editor.on('transaction', sync);

        return {
          dom,
          // El botón maneja sus propios eventos: ProseMirror no debe seleccionar, arrastrar ni interpretar teclas.
          // Ctrl/Cmd+tecla sí llega a ProseMirror: Ctrl+Z debe deshacer aunque el foco esté en el botón.
          stopEvent: event =>
            Boolean(button && event.target instanceof Node && button.contains(event.target))
            && !(event instanceof KeyboardEvent && (event.ctrlKey || event.metaKey)),
          ignoreMutation: () => true,
          destroy: () => editor.off('transaction', sync),
        };
      };
    },
  });
}
