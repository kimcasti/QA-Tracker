import { useEffect } from 'react';

/** Fija `document.title` mientras la página pública está montada y restaura el anterior. */
export function usePublicDocumentTitle(title: string) {
  useEffect(() => {
    const previous = window.document.title;
    window.document.title = title;
    return () => {
      window.document.title = previous;
    };
  }, [title]);
}
