import { Button } from 'antd';
import { motion, useReducedMotion } from 'motion/react';
import { NavyBackdropDecor, PUBLIC_NAVY_SURFACE } from '../NavyBackdrop';
import { PUBLIC_CONTAINER } from '../PublicShell';
import { OnDarkButton } from './OnDarkButton';
import { heroThread, type ThreadNode, type ThreadTone } from './landingContent';

type HeroTraceProps = {
  onSignup: () => void;
  onOpenExplainer: () => void;
};

const toneDotClass: Record<ThreadTone, string> = {
  success: 'bg-qa-success',
  danger: 'bg-qa-danger',
};

const ROW_STAGGER = 0.12;
const ROW_START = 0.1;
const LINE_DURATION = 0.9;

function StatusPill({ status }: { status: NonNullable<ThreadNode['status']> }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-qa-border px-2.5 py-0.5 text-sm font-medium text-qa-text">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${toneDotClass[status.tone]}`} />
      {status.label}
    </span>
  );
}

function ThreadRow({
  node,
  index,
  segments,
  reduceMotion,
}: {
  node: ThreadNode;
  index: number;
  segments: number;
  reduceMotion: boolean;
}) {
  const hasSegment = index < segments;
  const segmentDuration = LINE_DURATION / segments;

  return (
    <li className="relative pb-5">
      {hasSegment ? (
        <motion.span
          aria-hidden="true"
          className="absolute -bottom-2.5 left-[4px] top-2.5 w-0.5 origin-top bg-qa-accent"
          initial={reduceMotion ? false : { scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{
            duration: segmentDuration,
            delay: ROW_START + index * segmentDuration,
            ease: 'linear',
          }}
        />
      ) : null}
      <motion.div
        className={`relative ${node.nested ? 'pl-14' : 'pl-8'}`}
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: ROW_START + index * ROW_STAGGER, ease: 'easeOut' }}
      >
        {node.nested ? (
          <span
            aria-hidden="true"
            className="absolute left-[5px] top-[9px] h-0.5 w-[19px] bg-qa-accent"
          />
        ) : null}
        <span
          aria-hidden="true"
          className={`absolute top-[5px] h-2.5 w-2.5 rounded-full bg-qa-accent ${
            node.nested ? 'left-6' : 'left-0'
          }`}
        />
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-48">
            <p className="m-0 text-[0.8125rem] leading-5 text-qa-secondary">{node.kind}</p>
            <p className="m-0 text-base font-medium leading-snug text-qa-text">{node.text}</p>
          </div>
          {node.status ? <StatusPill status={node.status} /> : null}
        </div>
      </motion.div>
    </li>
  );
}

export function HeroTrace({ onSignup, onOpenExplainer }: HeroTraceProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const { nodes, report, caption } = heroThread;
  const segments = nodes.length;
  const reportDelay = ROW_START + nodes.length * ROW_STAGGER;

  return (
    <section
      id="hero"
      className={`${PUBLIC_NAVY_SURFACE} py-14 sm:py-20 lg:py-24`}
    >
      <NavyBackdropDecor />
      <div
        className={`${PUBLIC_CONTAINER} pointer-events-none grid gap-10 *:pointer-events-auto lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-16`}
      >
        <div>
          <h1
            className="qa-display m-0 text-white"
            style={{ fontSize: 'clamp(2.25rem, 1.2rem + 4.6vw, 4.25rem)' }}
          >
            Centraliza tu QA y deja el caos atrás
          </h1>
          <p className="m-0 mt-6 max-w-[34rem] text-[1.125rem] leading-[1.55] text-white/80">
            Gestiona funcionalidades, pruebas, ejecuciones, bugs y reportes en un solo lugar. Menos
            hojas sueltas, más contexto para decidir.
          </p>

          <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-5">
            <OnDarkButton onClick={onSignup} className="!w-full sm:!w-auto">
              Probar gratis ahora
            </OnDarkButton>
            <Button
              type="text"
              size="large"
              onClick={onOpenExplainer}
              className="!px-3 !text-white !underline !underline-offset-4 hover:!bg-white/10 hover:!text-white focus-visible:!outline-white"
            >
              Ver cómo funciona
            </Button>
          </div>

          <p className="m-0 mt-5 text-sm text-white/65">
            Sin tarjeta de crédito. Configuración inicial en minutos.
          </p>
        </div>

        <figure className="m-0 rounded-2xl bg-white p-5 text-qa-text shadow-[0_24px_60px_rgba(11,41,69,0.35)] sm:p-7">
          <figcaption className="mb-5 text-sm text-qa-secondary">{caption}</figcaption>
          <ol className="m-0 list-none p-0">
            {nodes.map((node, index) => (
              <ThreadRow
                key={node.id}
                node={node}
                index={index}
                segments={segments}
                reduceMotion={reduceMotion}
              />
            ))}
            <li className="relative">
              <motion.div
                className="relative pl-8"
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: reportDelay, ease: 'easeOut' }}
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-[5px] h-2.5 w-2.5 rounded-full bg-qa-accent"
                />
                <p className="m-0 text-[0.8125rem] leading-5 text-qa-secondary">{report.kind}</p>
                <p className="m-0 text-base font-medium leading-snug text-qa-text">
                  {report.summary}
                </p>
                <p className="m-0 mt-3 rounded-lg bg-qa-primary px-4 py-3 text-lg font-semibold text-white">
                  {report.decision}
                </p>
              </motion.div>
            </li>
          </ol>
        </figure>
      </div>
    </section>
  );
}
