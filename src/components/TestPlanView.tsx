import VoiceTextArea from './VoiceTextArea';
import {
  Button,
  Calendar,
  Card,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  TimePicker,
  Tooltip,
  Typography,
  message,
} from 'antd';
import {
  DeleteOutlined,
  NotificationOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useMemo, useRef, useState } from 'react';
import type { Ref } from 'react';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useModules } from '../modules/settings/hooks/useModules';
import { ParticipantSelect } from '../modules/participant-directory/components/ParticipantSelect';
import { useParticipantDirectoryMembers } from '../modules/participant-directory/hooks/useParticipantDirectoryMembers';
import { useSprints } from '../modules/settings/hooks/useSprints';
import { useTestPlans } from '../modules/test-plans/hooks/useTestPlans';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import { getCalendarAccessNote, isEventModalReadOnly } from '../modules/workspace/utils/calendarAccess';
import {
  CalendarEventType,
  FunctionalityScope,
  Priority,
  TestPlan,
  TestType,
} from '../types';
import { labelPriority } from '../i18n/labels';

const { Title, Text, Paragraph } = Typography;
const EVENT_DOT_CLASS: Record<CalendarEventType, string> = {
  [CalendarEventType.TEST]: 'bg-qa-primary',
  [CalendarEventType.CLIENT_MEETING]: 'bg-qa-accent',
  [CalendarEventType.DEMO]: 'bg-qa-secondary',
  [CalendarEventType.ONBOARDING]: 'bg-qa-warning',
  [CalendarEventType.FOLLOW_UP]: 'bg-qa-success',
  [CalendarEventType.REMINDER]: 'bg-qa-danger',
};

function EventDot({ type, size = 'md' }: { type: CalendarEventType; size?: 'sm' | 'md' }) {
  const sizeClass = size === 'sm' ? 'size-1.5' : 'size-2';
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full ${sizeClass} ${EVENT_DOT_CLASS[type] ?? 'bg-qa-secondary'}`}
    />
  );
}

function formatTimeLabel(value?: string) {
  if (!value) return '';
  const parsed = dayjs(value, 'HH:mm', true);
  return parsed.isValid() ? parsed.format('hh:mm A') : value;
}

function splitPeople(value?: string) {
  return (value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

const MAX_CELL_EVENTS = 3;
const ALL_EVENT_TYPES = Object.values(CalendarEventType);

// Los textos de la vista son literales en español; no dependen del idioma activo de dayjs.
const MONTH_NAMES_ES = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('es', { month: 'long' }).format(new Date(2024, month, 1)),
);
const MONTH_SHORT_ES = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('es', { month: 'short' })
    .format(new Date(2024, month, 1))
    .replace('.', ''),
);
const WEEKDAY_NAMES_ES = Array.from({ length: 7 }, (_, day) =>
  new Intl.DateTimeFormat('es', { weekday: 'long' }).format(new Date(2024, 0, 7 + day)),
);

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatMonthYear(date: Dayjs) {
  return `${MONTH_NAMES_ES[date.month()]} de ${date.year()}`;
}

function formatLongDay(date: Dayjs) {
  return capitalize(`${WEEKDAY_NAMES_ES[date.day()]} ${date.date()} de ${MONTH_NAMES_ES[date.month()]}`);
}

function formatShortDay(value: string) {
  const parsed = dayjs(value);
  return `${parsed.date()} ${MONTH_SHORT_ES[parsed.month()]}`;
}

function formatEventCount(count: number) {
  return `${count} ${count === 1 ? 'evento' : 'eventos'}`;
}

function compareEvents(a: TestPlan, b: TestPlan) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.time && b.time) return a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
  if (a.time) return -1;
  if (b.time) return 1;
  return 0;
}

function distinctTypes(items: TestPlan[]) {
  return ALL_EVENT_TYPES.filter(type => items.some(item => item.eventType === type));
}

function EventRow({
  item,
  showDate,
  onOpen,
}: {
  item: TestPlan;
  showDate: boolean;
  onOpen: (plan: TestPlan) => void;
}) {
  const details = [
    item.eventType,
    item.time ? formatTimeLabel(item.time) : '',
    item.owner || '',
  ].filter(Boolean);

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="flex min-h-11 w-full items-start gap-2 rounded-xl px-2 py-2 text-left hover:bg-qa-accent-soft"
    >
      <span className="mt-1.5 flex shrink-0">
        <EventDot type={item.eventType} />
      </span>
      <span className="block min-w-0 flex-1">
        <span className="block break-words text-sm font-medium text-qa-text">{item.title}</span>
        <span className="block break-words text-xs text-qa-secondary">{details.join(' · ')}</span>
      </span>
      {showDate && (
        <span className="mt-0.5 shrink-0 text-xs font-semibold text-qa-secondary">
          {formatShortDay(item.date)}
        </span>
      )}
    </button>
  );
}

function AgendaPanel({
  title,
  subtitle,
  events,
  showDate,
  emptyText,
  onOpenEvent,
  onAdd,
  panelRef,
}: {
  title: string;
  subtitle?: string;
  events: TestPlan[];
  showDate: boolean;
  emptyText: string;
  onOpenEvent: (plan: TestPlan) => void;
  onAdd?: () => void;
  panelRef?: Ref<HTMLDivElement>;
}) {
  return (
    <div ref={panelRef} className="min-w-0 rounded-2xl border border-qa-border bg-qa-card p-4">
      <div className="mb-2 flex flex-col gap-3 md:flex-row md:items-center md:justify-between 2xl:flex-col 2xl:items-stretch">
        <div className="min-w-0">
          <h3 className="m-0 break-words text-base font-semibold text-qa-text">{title}</h3>
          {subtitle && <div className="text-xs text-qa-secondary">{subtitle}</div>}
        </div>
        {onAdd && (
          <Button icon={<PlusOutlined />} onClick={onAdd} className="!h-11 !w-full md:!w-auto 2xl:!w-full">
            Añadir evento este día
          </Button>
        )}
      </div>
      {events.length === 0 ? (
        <p className="m-0 py-2 text-sm text-qa-secondary">{emptyText}</p>
      ) : (
        <div className="grid grid-cols-1 gap-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-1">
          {events.map(item => (
            <EventRow key={item.id} item={item} showDate={showDate} onOpen={onOpenEvent} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function TestPlanView({ projectId }: { projectId?: string }) {
  const { t } = useTranslation();
  const { isViewer, canCreateEvents, canEditEvents } = useWorkspaceAccess();
  const { data: plansData, save: savePlan, delete: deletePlan } = useTestPlans(projectId);
  const { data: modulesData = [] } = useModules(projectId);
  const { data: sprintsData = [] } = useSprints(projectId);

  const plans = useMemo(() => (Array.isArray(plansData) ? plansData : []), [plansData]);

  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<TestPlan | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Dayjs>(() => dayjs());
  const [calendarMode, setCalendarMode] = useState<'month' | 'year'>('month');
  const isMdUp = useMediaQuery('(min-width: 768px)');
  const dayPanelRef = useRef<HTMLDivElement>(null);
  const [planForm] = Form.useForm();
  // Crear y editar son permisos distintos (Developer/Designer crean, pero no editan ni eliminan).
  // Un evento existente se abre en solo lectura sin permiso de edición; uno nuevo, sin permiso de crear.
  const isModalReadOnly = isEventModalReadOnly({ editing: Boolean(editingPlan), canCreateEvents, canEditEvents });
  const calendarAccessNote = getCalendarAccessNote({ isViewer, canCreateEvents, canEditEvents });
  const { data: participantDirectoryMembers = [] } = useParticipantDirectoryMembers(isEventModalOpen);
  const selectedEventType =
    Form.useWatch('eventType', planForm) || editingPlan?.eventType || CalendarEventType.TEST;
  const watchedOwnerSelection = Form.useWatch('ownerSelection', planForm) as string[] | undefined;
  const watchedAttendeeList = Form.useWatch('attendeeList', planForm) as string[] | undefined;
  const isTestEvent = selectedEventType === CalendarEventType.TEST;
  const ownerExtraOptions = useMemo(
    () => (watchedOwnerSelection || []).map(value => ({ label: value, value })),
    [watchedOwnerSelection],
  );
  const attendeeExtraOptions = useMemo(
    () => (watchedAttendeeList || []).map(value => ({ label: value, value })),
    [watchedAttendeeList],
  );

  const { eventsByDay, eventsByMonth } = useMemo(() => {
    const byDay = new Map<string, TestPlan[]>();
    const byMonth = new Map<string, TestPlan[]>();
    [...plans].sort(compareEvents).forEach(plan => {
      const dayKey = plan.date;
      const monthKey = plan.date.slice(0, 7);
      byDay.set(dayKey, [...(byDay.get(dayKey) ?? []), plan]);
      byMonth.set(monthKey, [...(byMonth.get(monthKey) ?? []), plan]);
    });
    return { eventsByDay: byDay, eventsByMonth: byMonth };
  }, [plans]);

  const getDayEvents = (date: Dayjs) => eventsByDay.get(date.format('YYYY-MM-DD')) ?? [];
  const getMonthEvents = (date: Dayjs) => eventsByMonth.get(date.format('YYYY-MM')) ?? [];

  const isYearMode = calendarMode === 'year';
  const periodEvents = useMemo(() => {
    if (!isYearMode) return eventsByMonth.get(selectedDate.format('YYYY-MM')) ?? [];
    const yearPrefix = selectedDate.format('YYYY');
    return plans.filter(plan => plan.date.startsWith(yearPrefix));
  }, [isYearMode, eventsByMonth, plans, selectedDate]);
  const periodLabel = isYearMode
    ? `Eventos de ${selectedDate.year()}`
    : `Eventos de ${formatMonthYear(selectedDate)}`;
  const selectedDayEvents = getDayEvents(selectedDate);
  const selectedMonthEvents = getMonthEvents(selectedDate);

  const closeEventModal = () => {
    setIsEventModalOpen(false);
    setEditingPlan(null);
    planForm.resetFields();
  };

  const openNewEventModal = (date?: Dayjs) => {
    setEditingPlan(null);
    setIsEventModalOpen(true);
    planForm.resetFields();
    planForm.setFieldsValue({
      eventType: CalendarEventType.TEST,
      scope: FunctionalityScope.TOTAL,
      priority: Priority.MEDIUM,
      testType: TestType.REGRESSION,
      date: date ?? dayjs(),
      time: null,
      ownerSelection: [],
      attendeeList: [],
    });
  };

  const openEditEventModal = (plan: TestPlan) => {
    setEditingPlan(plan);
    setIsEventModalOpen(true);
    planForm.resetFields();
    planForm.setFieldsValue({
      ...plan,
      date: dayjs(plan.date),
      time: plan.time ? dayjs(plan.time, 'HH:mm') : null,
      ownerSelection: plan.owner ? [plan.owner] : [],
      attendeeList: splitPeople(plan.attendees),
    });
  };

  const handleDeleteEvent = async () => {
    if (!editingPlan || !canEditEvents) return;

    Modal.confirm({
      title: '¿Eliminar evento?',
      content: 'Esta acción no se puede deshacer.',
      okText: 'Eliminar',
      okButtonProps: { danger: true },
      cancelText: 'Cancelar',
      centered: true,
      onOk: async () => {
        try {
          await deletePlan(editingPlan.id);
          message.success('Evento eliminado');
          closeEventModal();
        } catch (error) {
          console.error('Event delete failed:', error);
          message.error('No se pudo eliminar el evento. Inténtalo de nuevo.');
        }
      },
    });
  };

  const handleSaveEvent = async () => {
    if (isSaving || isModalReadOnly) return;

    let values;
    try {
      values = await planForm.validateFields();
    } catch {
      return;
    }

    const eventType = values.eventType as CalendarEventType;
    const nextIsTestEvent = eventType === CalendarEventType.TEST;

    const payload: TestPlan = {
      id: editingPlan?.id || `plan-${Date.now()}`,
      projectId: editingPlan?.projectId || projectId || '',
      eventType,
      title: values.title,
      date: values.date.format('YYYY-MM-DD'),
      time: values.time ? (values.time as Dayjs).format('HH:mm') : undefined,
      description: values.description,
      owner: values.ownerSelection?.[0]?.trim() || undefined,
      attendees:
        values.attendeeList
          ?.map((item: string) => item.trim())
          .filter(Boolean)
          .join(', ') || undefined,
      scope: nextIsTestEvent ? values.scope : undefined,
      impactModules: nextIsTestEvent ? values.impactModules || [] : undefined,
      sprint: nextIsTestEvent ? values.sprint : undefined,
      testType: nextIsTestEvent ? values.testType : undefined,
      priority: nextIsTestEvent ? values.priority : undefined,
      jiraId: nextIsTestEvent ? values.jiraId?.trim() || undefined : undefined,
    };

    setIsSaving(true);
    try {
      await savePlan(payload);
      message.success(editingPlan ? 'Evento actualizado' : 'Evento guardado correctamente');
      closeEventModal();
    } catch (error) {
      console.error('Event save failed:', error);
      message.error('No se pudo guardar el evento. Inténtalo de nuevo.');
    } finally {
      setIsSaving(false);
    }
  };

  const scrollToDayPanel = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    dayPanelRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  const renderDesktopDateCell = (date: Dayjs) => {
    const listData = getDayEvents(date);

    if (listData.length === 0) return null;

    const visibleCount = listData.length > MAX_CELL_EVENTS ? MAX_CELL_EVENTS - 1 : listData.length;

    return (
      <ul className="m-0 list-none space-y-0.5 p-0">
        {listData.slice(0, visibleCount).map(item => {
          const label = `${item.eventType}: ${item.title}${
            item.time ? `, ${formatTimeLabel(item.time)}` : ''
          }`;
          return (
            <li key={item.id}>
              <Tooltip
                title={
                  <div className="space-y-1">
                    <div className="font-semibold">{item.title}</div>
                    <div>{item.eventType}</div>
                    {item.time && <div>Hora: {formatTimeLabel(item.time)}</div>}
                    {item.owner && <div>Responsable: {item.owner}</div>}
                    {item.sprint && <div>Sprint: {item.sprint}</div>}
                  </div>
                }
              >
                <button
                  type="button"
                  aria-label={label}
                  className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-0 text-left text-[11px] font-medium leading-5 text-qa-text hover:bg-qa-accent-soft"
                  onClick={event => {
                    event.stopPropagation();
                    openEditEventModal(item);
                  }}
                >
                  <EventDot type={item.eventType} />
                  <span className="min-w-0 truncate">
                    {item.time ? `${formatTimeLabel(item.time)} · ` : ''}
                    {item.title}
                  </span>
                </button>
              </Tooltip>
            </li>
          );
        })}
        {listData.length > MAX_CELL_EVENTS && (
          <li>
            <button
              type="button"
              className="px-1.5 py-0 text-[11px] font-semibold leading-5 text-qa-primary hover:underline"
              onClick={event => {
                event.stopPropagation();
                setSelectedDate(date);
                scrollToDayPanel();
              }}
            >
              +{listData.length - visibleCount} más
            </button>
          </li>
        )}
      </ul>
    );
  };

  const renderDesktopMonthCell = (date: Dayjs) => {
    const listData = getMonthEvents(date);

    if (listData.length === 0) return null;

    return (
      <div className="flex flex-col gap-1 px-1.5">
        <span className="text-xs font-semibold text-qa-text">
          {formatEventCount(listData.length)}
        </span>
        <span className="flex flex-wrap items-center gap-1">
          {distinctTypes(listData).map(type => (
            <EventDot key={type} type={type} />
          ))}
        </span>
      </div>
    );
  };

  const renderMobileCell = (date: Dayjs, type: string) => {
    const isMonthCell = type === 'month';
    const unit = isMonthCell ? 'month' : 'day';
    const listData = isMonthCell ? getMonthEvents(date) : getDayEvents(date);
    const isSelected = date.isSame(selectedDate, unit);
    const isToday = date.isSame(dayjs(), unit);
    const isOtherMonth = !isMonthCell && !date.isSame(selectedDate, 'month');
    const stateClass = isSelected
      ? 'bg-qa-primary font-semibold text-white'
      : isToday
        ? 'border border-qa-primary font-semibold text-qa-primary'
        : isOtherMonth
          ? 'text-qa-muted'
          : 'text-qa-text';
    const dotTypes = isMonthCell ? [] : distinctTypes(listData).slice(0, MAX_CELL_EVENTS);

    return (
      <div
        className={`mx-auto flex h-11 w-full max-w-11 flex-col items-center justify-center rounded-full text-sm ${stateClass}`}
      >
        <span className="leading-none">
          {isMonthCell ? MONTH_SHORT_ES[date.month()] : date.date()}
        </span>
        <span className="mt-0.5 flex h-1.5 items-center justify-center gap-0.5">
          {isMonthCell
            ? listData.length > 0 && (
                <span
                  className={`inline-block size-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-qa-accent'}`}
                />
              )
            : dotTypes.map(dotType =>
                isSelected ? (
                  <span key={dotType} className="inline-block size-1.5 rounded-full bg-white" />
                ) : (
                  <EventDot key={dotType} type={dotType} size="sm" />
                ),
              )}
        </span>
      </div>
    );
  };

  const handleCalendarSelect = (date: Dayjs, info: { source: string }) => {
    setSelectedDate(date);
    if (info.source === 'month' && calendarMode === 'year') setCalendarMode('month');
  };

  const handlePanelChange = (date: Dayjs, mode: 'month' | 'year') => {
    setSelectedDate(date);
    setCalendarMode(mode);
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <Title level={2} className="!m-0 !font-bold !text-qa-text">
            Calendario
          </Title>
          <Text type="secondary" className="!text-qa-secondary">
            Organiza pruebas, reuniones con cliente, demos, inducciones y recordatorios del
            proyecto en una sola agenda.
          </Text>
          {calendarAccessNote === 'viewer' && (
            <Space size={[8, 8]} wrap>
              <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
                Solo lectura
              </Tag>
              <Text type="secondary">
                Puedes consultar la agenda, pero no crear ni modificar eventos.
              </Text>
            </Space>
          )}
          {calendarAccessNote === 'create-only' && (
            <Space size={[8, 8]} wrap>
              <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
                Solo crear
              </Tag>
              <Text type="secondary">
                Puedes programar eventos nuevos, pero no modificar ni eliminar los existentes.
              </Text>
            </Space>
          )}
        </div>
        {canCreateEvents && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => openNewEventModal()}
            className="rounded-lg h-10 px-6"
          >
            Nuevo evento
          </Button>
        )}
      </div>

      <Card
        className="rounded-2xl shadow-sm !border-qa-border p-0 overflow-hidden"
        classNames={{ body: '!p-0' }}
      >
        <div className="border-b border-qa-border bg-qa-card p-4 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <Title level={4} className="!m-0">
                Agenda del proyecto
              </Title>
              <Text type="secondary">
                Visualiza y gestiona las actividades programadas del mes por tipo de evento.
              </Text>
            </div>
            <div className="flex min-w-0 flex-col gap-2 lg:items-end">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                {periodLabel}
              </div>
              <div className="flex flex-wrap gap-2 lg:justify-end">
                {ALL_EVENT_TYPES.map(type => {
                  const count = periodEvents.filter(item => item.eventType === type).length;
                  return (
                    <span
                      key={type}
                      className={`inline-flex items-center gap-1.5 rounded-full border border-qa-border bg-qa-card px-3 py-1 text-xs ${
                        count === 0 ? 'text-qa-secondary' : 'text-qa-text'
                      }`}
                    >
                      <EventDot type={type} />
                      <span>{type}</span>
                      <span className="font-semibold">{count}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 p-3 sm:p-4 2xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="order-1 min-w-0 md:order-2 2xl:order-1">
            {isMdUp ? (
              <Calendar
                className="test-calendar"
                value={selectedDate}
                mode={calendarMode}
                onPanelChange={handlePanelChange}
                onSelect={handleCalendarSelect}
                cellRender={(date, info) => {
                  if (info.type === 'date') return renderDesktopDateCell(date);
                  if (info.type === 'month') return renderDesktopMonthCell(date);
                  return info.originNode;
                }}
              />
            ) : (
              <Calendar
                className="test-calendar"
                fullscreen={false}
                value={selectedDate}
                mode={calendarMode}
                onPanelChange={handlePanelChange}
                onSelect={handleCalendarSelect}
                fullCellRender={(date, info) => renderMobileCell(date, info.type)}
              />
            )}
          </div>
          <div className="order-2 flex min-w-0 flex-col gap-4 md:order-1 2xl:order-2">
            <AgendaPanel
              panelRef={dayPanelRef}
              title={
                isYearMode
                  ? capitalize(formatMonthYear(selectedDate))
                  : formatLongDay(selectedDate)
              }
              subtitle={formatEventCount(
                isYearMode ? selectedMonthEvents.length : selectedDayEvents.length,
              )}
              events={isYearMode ? selectedMonthEvents : selectedDayEvents}
              showDate={isYearMode}
              emptyText={isYearMode ? 'Sin eventos este mes.' : 'Sin eventos este día.'}
              onOpenEvent={openEditEventModal}
              onAdd={canCreateEvents && !isYearMode ? () => openNewEventModal(selectedDate) : undefined}
            />
            {!isMdUp && !isYearMode && (
              <AgendaPanel
                title={`Todos los eventos de ${MONTH_NAMES_ES[selectedDate.month()]}`}
                events={selectedMonthEvents}
                showDate
                emptyText="Sin eventos este mes."
                onOpenEvent={openEditEventModal}
              />
            )}
          </div>
        </div>
      </Card>

      <Modal
        title={
          <span className="text-xl font-bold text-slate-800">
            {isModalReadOnly ? 'Detalle del evento' : editingPlan ? 'Editar evento' : 'Crear nuevo evento'}
          </span>
        }
        open={isEventModalOpen}
        onCancel={closeEventModal}
        width={760}
        centered
        footer={
          isModalReadOnly
            ? [
                <Button key="close" onClick={closeEventModal}>
                  Cerrar
                </Button>,
              ]
            : [
                <Button key="cancel" onClick={closeEventModal}>
                  Cancelar
                </Button>,
                editingPlan ? (
                  <Button key="delete" danger icon={<DeleteOutlined />} onClick={handleDeleteEvent}>
                    Eliminar
                  </Button>
                ) : null,
                <Button key="ok" type="primary" loading={isSaving} onClick={handleSaveEvent}>
                  {editingPlan ? 'Guardar cambios' : 'Guardar evento'}
                </Button>,
              ]
        }
      >
        <Form form={planForm} layout="vertical" className="mt-4" disabled={isModalReadOnly}>
          <Row gutter={16}>
            <Col xs={24} sm={14}>
              <Form.Item name="title" label="Título" rules={[{ required: true }]}>
                <Input placeholder="Ej: Demo de avance con cliente" className="h-10 rounded-lg" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item name="eventType" label="Tipo de evento" rules={[{ required: true }]}>
                <Select
                  className="h-10 rounded-lg"
                  options={Object.values(CalendarEventType).map(type => ({
                    label: type,
                    value: type,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="date" label="Fecha" rules={[{ required: true }]}>
                <DatePicker className="w-full h-10 rounded-lg" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="time" label="Hora">
                <TimePicker
                  className="w-full h-10 rounded-lg"
                  format="HH:mm"
                  classNames={{ popup: { root: 'calendar-time-picker-popup' } }}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="ownerSelection" label="Responsable">
                <ParticipantSelect
                  members={participantDirectoryMembers}
                  valueField="fullName"
                  multiple
                  allowCustomOptions
                  placeholder="Selecciona un responsable del workspace o escribe uno manualmente"
                  extraOptions={ownerExtraOptions}
                  onChange={values => planForm.setFieldValue('ownerSelection', values.slice(-1))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="attendeeList" label="Participantes">
                <ParticipantSelect
                  members={participantDirectoryMembers}
                  valueField="fullName"
                  multiple
                  allowCustomOptions
                  placeholder="Selecciona participantes del workspace o escribe participantes extra"
                  extraOptions={attendeeExtraOptions}
                />
              </Form.Item>
            </Col>
          </Row>

          {isTestEvent ? (
            <>
              <Divider className="!mt-2 !mb-5" />
              <Row gutter={16}>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="scope"
                    label="Alcance funcional"
                    rules={[{ required: true }]}
                  >
                    <Select
                      options={Object.values(FunctionalityScope).map(value => ({
                        label: value,
                        value,
                      }))}
                      className="h-10 rounded-lg"
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={16}>
                  <Form.Item
                    name="impactModules"
                    label="Módulos de impacto"
                    rules={[{ required: true }]}
                  >
                    <Select
                      mode="multiple"
                      placeholder="Selecciona módulos"
                      options={modulesData.map(module => ({
                        label: module.name,
                        value: module.name,
                      }))}
                      className="rounded-lg"
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} sm={8}>
                  <Form.Item name="sprint" label="Sprint" rules={[{ required: true }]}>
                    <Select
                      placeholder="Selecciona el sprint"
                      className="h-10 rounded-lg"
                      options={sprintsData.map(sprint => ({
                        label: sprint.name,
                        value: sprint.name,
                      }))}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item name="testType" label="Tipo de prueba" rules={[{ required: true }]}>
                    <Select
                      options={Object.values(TestType).map(type => ({
                        label: type,
                        value: type,
                      }))}
                      className="h-10 rounded-lg"
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item name="priority" label="Nivel de prioridad" rules={[{ required: true }]}>
                    <Select
                      options={Object.values(Priority).map(priority => ({
                        label: labelPriority(priority, t),
                        value: priority,
                      }))}
                      className="h-10 rounded-lg"
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item name="jiraId" label="Historia de Jira (opcional)">
                <Input placeholder="Ej: JIRA-123" className="h-10 rounded-lg" />
              </Form.Item>
            </>
          ) : (
            <Card className="rounded-2xl border-slate-100 bg-slate-50/70 mb-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white border border-slate-100 flex items-center justify-center shrink-0">
                  <NotificationOutlined className="text-slate-500" />
                </div>
                <div>
                  <Text strong className="block text-slate-800">
                    Evento operativo del proyecto
                  </Text>
                  <Paragraph type="secondary" className="!mb-0 text-sm">
                    Usa este tipo para reuniones con cliente, demos, inducciones, seguimientos o
                    recordatorios. Solo necesitas la información general del evento.
                  </Paragraph>
                </div>
              </div>
            </Card>
          )}

          <Form.Item name="description" label="Descripción" rules={[{ required: true }]}>
            <VoiceTextArea voiceSessionKey={`${projectId}:${editingPlan?.id || 'new'}:${isEventModalOpen}`}
              rows={4}
              placeholder={
                isTestEvent
                  ? 'Describe el objetivo, alcance o detalles de la planificación de pruebas...'
                  : 'Describe el propósito, acuerdos esperados o pendiente a recordar...'
              }
              className="rounded-lg"
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
