import { useId, useState } from 'react';
import type { ObservationContext } from '../types/contract';
import type { CapturedFieldView } from '../embed/protocol';
import type { WidgetMessages } from './messages';

type Lang = 'es' | 'en';

function pairs(record: Record<string, unknown> | undefined) {
  if (!record) return '';
  return Object.entries(record)
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : String(value)}`)
    .join(' · ');
}

/** Valor actual, en lenguaje llano, de cada dato que se enviará (solo lo que el anfitrión recogió de verdad). */
export function describeFieldValue(id: string, ctx: ObservationContext, t: WidgetMessages, lang: Lang): string {
  switch (id) {
    case 'app':
      return [ctx.app.name, ctx.app.version, ctx.app.environment].filter(Boolean).join(' · ');
    case 'page': {
      const parts = [`${t.fields.path}: ${ctx.page.path}`];
      if (ctx.page.title) parts.push(`${t.fields.titleLabel}: ${ctx.page.title}`);
      if (ctx.page.module) parts.push(`${t.fields.module}: ${ctx.page.module}`);
      const query = pairs(ctx.page.query);
      if (query) parts.push(`${t.fields.filtersInUrl}: ${query}`);
      return parts.join(' — ');
    }
    case 'filters':
      return pairs(ctx.filters);
    case 'state':
      return pairs(ctx.state);
    case 'trail':
      return (ctx.trail ?? []).map(step => `${step.path} (${step.secondsOnPage} ${t.seconds})`).join(' → ');
    case 'secondsOnPage':
      return ctx.secondsOnPage === undefined ? '' : `${ctx.secondsOnPage} ${t.seconds}`;
    case 'device': {
      const d = ctx.device;
      if (!d) return '';
      const parts: string[] = [];
      if (d.viewport) parts.push(`${t.fields.viewport}: ${d.viewport.width}×${d.viewport.height}`);
      if (d.screen) parts.push(`${t.fields.screen}: ${d.screen.width}×${d.screen.height}`);
      if (d.userAgent) parts.push(`${t.fields.browser}: ${d.userAgent}`);
      if (d.language) parts.push(`${t.fields.language}: ${d.language}`);
      if (d.timezone) parts.push(`${t.fields.timezone}: ${d.timezone}`);
      return parts.join(' · ');
    }
    case 'capturedAt': {
      if (!ctx.capturedAt) return '';
      const date = new Date(ctx.capturedAt);
      return Number.isNaN(date.getTime()) ? ctx.capturedAt : date.toLocaleString(lang === 'es' ? 'es' : 'en');
    }
    default:
      return '';
  }
}

interface Props {
  fields: CapturedFieldView[];
  context: ObservationContext | null;
  t: WidgetMessages;
  lang: Lang;
}

export default function ContextDisclosure({ fields, context, t, lang }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section className="mb-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
      <p className="m-0">
        {t.summaryLine}{' '}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(value => !value)}
          className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-[#123f68] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
        >
          {open ? t.summaryHide : t.summaryLink}
        </button>
      </p>
      <div id={panelId} hidden={!open} className="max-h-[32vh] overflow-y-auto overscroll-contain">
        {open && (
          <>
            <p className="mb-1 mt-2 font-semibold text-slate-700">{t.disclosureTitle}</p>
            <dl className="m-0 space-y-1.5">
              {fields.map(field => {
                const value = context ? describeFieldValue(field.id, context, t, lang) : '';
                return (
                  <div key={field.id}>
                    <dt className="font-semibold text-slate-700">{field.label}</dt>
                    <dd className="m-0 break-words text-slate-500">
                      <span className="block">{field.description}</span>
                      <span className="block text-slate-700">{value || t.disclosureEmpty}</span>
                    </dd>
                  </div>
                );
              })}
            </dl>
            <p className="mb-0 mt-2">{t.disclosureScreenshot}</p>
            <p className="mb-0 mt-1 font-semibold text-slate-700">{t.disclosureNever}</p>
          </>
        )}
      </div>
    </section>
  );
}
