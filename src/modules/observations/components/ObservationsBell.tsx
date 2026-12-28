import { useRef, useState } from 'react';
import { BellOutlined } from '@ant-design/icons';
import { Badge, Button, Drawer, Popover } from 'antd';
import { useTranslation } from 'react-i18next';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { currentLocale } from '../../../i18n/format';
import { qaPalette } from '../../../theme/palette';
import type { ObservationSummary, ObservationSummaryItem } from '../types/model';
import { formatRelativeTime } from '../utils/observationSummary';

const ROW_CLASS =
  'w-full cursor-pointer rounded-lg border-0 bg-transparent px-2 text-left outline-none hover:bg-qa-accent-soft focus-visible:bg-qa-accent-soft focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-qa-accent';

interface ObservationsBellProps {
  /** Sin resumen (rol sin lectura, cargando o petición fallida) no se muestra la campana. */
  summary?: ObservationSummary;
  onOpenProject: (projectKey: string, projectDocumentId: string) => void;
}

export function ObservationsBell({ summary, onOpenProject }: ObservationsBellProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Por debajo de 640 px el panel no cabe junto a la campana: se abre como cajón inferior.
  const isWide = useMediaQuery('(min-width: 640px)');

  if (!summary) return null;

  const excerptText = (item: ObservationSummaryItem) => {
    if (item.excerpt) return item.excerpt;
    if (item.result === 'ok') return t('observations.ok_given');
    if (item.hasScreenshot) return t('observations.notifications.screenshot');
    if (item.hasRecording) return t('observations.notifications.recording');
    return t('observations.notifications.noNote');
  };

  const openProject = (projectKey: string, projectDocumentId: string) => {
    setOpen(false);
    onOpenProject(projectKey, projectDocumentId);
  };

  const list =
    summary.projects.length === 0 ? (
      <p className="m-0 px-2 py-2 text-qa-secondary">{t('observations.notifications.empty')}</p>
    ) : (
      <>
        {summary.projects.map(project => {
          const name = project.projectName || project.projectKey;
          const remaining = project.pendingCount - project.latest.length;
          const select = () => openProject(project.projectKey, project.projectDocumentId);
          return (
            <div key={project.projectKey} className="border-0 border-t border-solid border-qa-border py-1">
              <button
                type="button"
                onClick={select}
                aria-label={t('observations.notifications.projectAria', { project: name, count: project.pendingCount })}
                className={`${ROW_CLASS} flex min-h-11 items-center justify-between gap-2`}
              >
                <span className="min-w-0 truncate font-semibold text-qa-text">{name}</span>
                <span className="shrink-0 rounded-full bg-qa-primary px-2 text-xs font-semibold leading-5 text-white">
                  {project.pendingCount}
                </span>
              </button>
              {project.latest.map(item => {
                const relative = formatRelativeTime(item.createdAt, currentLocale());
                return (
                  <button
                    key={item.documentId}
                    type="button"
                    onClick={select}
                    className={`${ROW_CLASS} block min-h-11 py-1.5`}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate text-[13px] font-medium text-qa-text">
                        {item.reporterName || t('observations.notifications.anonymous')}
                      </span>
                      <span className="shrink-0 text-xs text-qa-secondary">
                        {relative ?? t('observations.notifications.justNow')}
                      </span>
                    </span>
                    <span className="block truncate text-xs text-qa-secondary">{excerptText(item)}</span>
                  </button>
                );
              })}
              {remaining > 0 ? (
                <p className="m-0 px-2 py-1 text-xs text-qa-secondary">
                  {t('observations.notifications.more', { count: remaining })}
                </p>
              ) : null}
            </div>
          );
        })}
      </>
    );

  const popoverPanel = (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={t('observations.notifications.title')}
      tabIndex={-1}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        setOpen(false);
        buttonRef.current?.focus();
      }}
      className="outline-none"
    >
      <p className="m-0 mb-2 px-2 text-sm font-semibold text-qa-text">
        {t('observations.notifications.title')}
      </p>
      <div className="max-h-[min(70vh,480px)] overflow-y-auto overflow-x-hidden">{list}</div>
    </div>
  );

  const bellButton = (
    <Button
      ref={buttonRef}
      type="text"
      icon={<BellOutlined className="text-lg" />}
      aria-label={t('observations.notifications.bellAria', { count: summary.totalPending })}
      aria-haspopup="dialog"
      aria-expanded={open}
      // En pantallas anchas abre y cierra el Popover.
      onClick={isWide ? undefined : () => setOpen(true)}
      className="!h-11 !w-11 shrink-0 rounded-xl text-qa-secondary"
    />
  );

  return (
    <>
      <Badge count={summary.totalPending} overflowCount={99} color={qaPalette.primary} offset={[-8, 8]}>
        {isWide ? (
          <Popover
            trigger="click"
            placement="bottomRight"
            open={open}
            onOpenChange={setOpen}
            // El panel se pinta al final del documento: se le lleva el foco para usarlo con teclado.
            afterOpenChange={visible => {
              if (visible) panelRef.current?.focus({ preventScroll: true });
            }}
            styles={{ container: { width: 'min(360px, calc(100vw - 24px))' } }}
            content={popoverPanel}
          >
            {bellButton}
          </Popover>
        ) : (
          bellButton
        )}
      </Badge>
      {isWide ? null : (
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          placement="bottom"
          title={t('observations.notifications.title')}
          // Alto según el contenido; el tope y el scroll interno los pone la sección.
          size="auto"
          destroyOnHidden
          styles={{
            wrapper: { borderRadius: '16px 16px 0 0' },
            section: { height: 'auto', maxHeight: '80dvh', borderRadius: '16px 16px 0 0' },
            body: { flex: '1 1 auto', padding: '8px 12px' },
            close: { width: 44, height: 44 },
          }}
        >
          {/* La cabecera del cajón ya separa: el primer grupo no repite el borde. */}
          <div className="[&>div:first-child]:border-t-0">{list}</div>
        </Drawer>
      )}
    </>
  );
}
