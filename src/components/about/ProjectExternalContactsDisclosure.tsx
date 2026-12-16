import React, { useId, useState } from 'react';
import { Button } from 'antd';
import { DownOutlined } from '@ant-design/icons';

/**
 * Subpanel plegable (cabecera con chevron, título, pastilla de recuento y acción opcional).
 * `summary` queda siempre visible bajo la cabecera; `children` se pliega; `footer` va al pie.
 */
export function ProjectExternalContactsDisclosure({ title, count, children, action, summary, footer }: {
  title: string; count: number | string; children: React.ReactNode;
  action?: React.ReactNode; summary?: React.ReactNode; footer?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  const panelId = useId();
  const hasBody = expanded || Boolean(summary);
  return (
    <div className="flex h-full min-w-0 flex-col rounded-2xl border border-qa-border bg-qa-card">
      <div className={`flex min-w-0 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5${hasBody ? ' border-b border-qa-border' : ''}`}>
        <Button type="text" className="!h-11 !min-w-0 !max-w-full !justify-start !gap-2 !whitespace-normal !px-2 !text-left !font-bold"
          aria-expanded={expanded} aria-controls={panelId} onClick={() => setExpanded(value => !value)}>
          <DownOutlined aria-hidden="true" className={`text-xs transition-transform motion-reduce:transition-none ${expanded ? 'rotate-0' : '-rotate-90'}`} />
          <span>{title}</span>
          <span aria-hidden="true" className="rounded-md bg-qa-accent-soft px-2 py-0.5 text-sm font-semibold text-qa-primary">{count}</span>
          <span className="sr-only">{` (${count})`}</span>
        </Button>
        {action}
      </div>
      {summary ? <div className="px-4 pt-4 pb-4 sm:px-5 sm:pt-5">{summary}</div> : null}
      <div id={panelId} hidden={!expanded} className={`px-4 pb-4 sm:px-5 sm:pb-5${summary ? '' : ' pt-4 sm:pt-5'}`}>{children}</div>
      {footer ? <div className="mt-auto border-t border-qa-border px-4 py-3 text-qa-secondary sm:px-5">{footer}</div> : null}
    </div>
  );
}
