import { Button, Modal } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { KeyboardEvent } from 'react';
import { BugitoFigure } from '../bugito/BugitoFigure';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { nextGuideStep, previousGuideStep, type ProductGuide } from './guides';

interface GuideModalProps {
  /** Basta con la forma mínima: la guía del calendario también la cumple. */
  guide: Pick<ProductGuide, 'pose' | 'label' | 'steps'>;
  open: boolean;
  /** Se llama al cerrar por cualquier vía (Entendido, X, Esc o clic fuera). */
  onClose: () => void;
}

/** Ventana de la guía: Bugito a la izquierda (arriba en móvil) y un paso cada vez. */
export function GuideModal({ guide, open, onClose }: GuideModalProps) {
  const { t } = useTranslation();
  const [stepIndex, setStepIndex] = useState(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(0);
  const isSmUp = useMediaQuery('(min-width: 640px)');

  const total = guide.steps.length;
  const step = guide.steps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === total - 1;

  // El foco sigue al título para que el lector de pantalla lea el paso nuevo.
  useEffect(() => {
    if (!open || shownStep.current === stepIndex) return;
    shownStep.current = stepIndex;
    titleRef.current?.focus();
  }, [open, stepIndex]);

  const goNext = () => setStepIndex(current => nextGuideStep(current, total));
  const goPrevious = () => setStepIndex(current => previousGuideStep(current, total));

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrevious();
    }
  };

  return (
    <Modal
      open={open}
      centered
      footer={null}
      width="min(720px, calc(100vw - 32px))"
      title={<span className="sr-only">{guide.label}</span>}
      onCancel={onClose}
      afterOpenChange={isOpen => {
        if (isOpen) titleRef.current?.focus();
      }}
      afterClose={() => {
        setStepIndex(0);
        shownStep.current = 0;
      }}
    >
      <div className="flex min-w-0 flex-col gap-5" onKeyDown={handleKeyDown}>
        <div className="flex min-w-0 flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-6">
          <div className="shrink-0 sm:w-40">
            <BugitoFigure pose={guide.pose} size={isSmUp ? 200 : 110} />
          </div>
          <div aria-live="polite" className="min-w-0 flex-1 self-stretch sm:min-h-64">
            <div key={step.id} className="qa-view-enter flex flex-col gap-3">
              <h2
                ref={titleRef}
                tabIndex={-1}
                className="m-0 text-xl font-bold text-qa-text outline-none sm:text-2xl"
              >
                {step.title}
              </h2>
              <p className="m-0 text-base text-qa-text">{step.body}</p>
              {step.items && (
                <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-sm text-qa-text">
                  {step.items.map(item => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3 border-t border-qa-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-center gap-3 sm:justify-start">
            <span className="text-sm font-semibold text-qa-secondary">
              {t('settings.guide_modal.step', { current: stepIndex + 1, total })}
            </span>
            <span aria-hidden="true" className="flex items-center gap-1.5">
              {guide.steps.map((item, index) => (
                <span
                  key={item.id}
                  className={`size-2 rounded-full ${
                    index === stepIndex ? 'bg-qa-primary' : index < stepIndex ? 'bg-qa-accent' : 'bg-qa-border'
                  }`}
                />
              ))}
            </span>
          </div>
          <div className="flex gap-2">
            <Button className="!h-11 flex-1 sm:flex-none" disabled={isFirst} onClick={goPrevious}>
              {t('settings.guide_modal.back')}
            </Button>
            {isLast ? (
              <Button type="primary" className="!h-11 flex-1 sm:flex-none" onClick={onClose}>
                {t('settings.guide_modal.done')}
              </Button>
            ) : (
              <Button type="primary" className="!h-11 flex-1 sm:flex-none" onClick={goNext}>
                {t('settings.guide_modal.next')}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
