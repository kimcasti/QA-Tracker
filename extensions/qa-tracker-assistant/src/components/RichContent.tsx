import {useMemo} from 'react';
import {sanitizeEvidence} from '../browser';

type Props = {html: string | null | undefined; className?: string};

/** Muestra HTML de la API o del portapapeles. Siempre se sanea antes de pintarlo. */
export function RichContent({html, className}: Props) {
  const clean = useMemo(() => sanitizeEvidence(html), [html]);
  return <div className={'rich-content ' + (className || '')} dangerouslySetInnerHTML={{__html: clean}} />;
}
