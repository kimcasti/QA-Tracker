import VoiceTextArea from '../../../components/VoiceTextArea';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  Modal,
  Row,
  Select,
  TimePicker,
  Typography,
  message,
} from 'antd';
import { DeleteOutlined, NotificationOutlined } from '@ant-design/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useModules } from '../../settings/hooks/useModules';
import { useSprints } from '../../settings/hooks/useSprints';
import { ParticipantSelect } from '../../participant-directory/components/ParticipantSelect';
import { useParticipantDirectoryMembers } from '../../participant-directory/hooks/useParticipantDirectoryMembers';
import { createExternalParticipant } from '../../participant-directory/services/participantDirectoryService';
import { CalendarEventType, FunctionalityScope, Priority, TestPlan, TestType } from '../../../types';
import { labelCalendarEventType, labelFunctionalityScope, labelPriority, labelTestType } from '../../../i18n/labels';
import { tr } from '../../../i18n/format';
import { useEventAvailability } from '../hooks/useEventAvailability';
import { useProjectContext } from '../hooks/useProjectContext';
import { getEventAvailability } from '../services/availabilityService';
import type { CalendarEntry, CalendarScope, WorkspaceBoardContext } from '../types';
import {
  buildBusyNotes,
  buildConflictLines,
  checkAvailabilityForSave,
  choosePeopleToCheck,
  type AvailabilitySlot,
} from '../utils/availability';
import { capitalize, formatShortDay, formatTimeRangeLabel } from '../utils/dateFormats';
import {
  getEventModalAccess,
  nextEndAfterStartChange,
  resolveZoneNotice,
  resolveEventTimeFields,
  validateEndTime,
} from '../utils/eventForm';
import { isSamePeopleList, resolveEventPeopleIds, resolveSelectedPeople, splitPeople } from '../utils/eventPeople';
import { formatTimeZoneLabel, isValidTime, minutesToTime, timeToMinutes } from '../utils/eventTime';
import { AvailabilityNotice } from './AvailabilityNotice';
import { ProjectDot } from './AgendaPanel';

const { Text, Paragraph } = Typography;

const DATE_FORMAT = 'YYYY-MM-DD';

function timeToPicker(value?: string | null): Dayjs | null {
  if (!isValidTime(value)) return null;
  const minutes = timeToMinutes(value);
  return dayjs().startOf('day').hour(Math.floor(minutes / 60)).minute(minutes % 60);
}

function pickerToTime(value?: Dayjs | null): string | undefined {
  return value ? value.format('HH:mm') : undefined;
}

function pickerToMinutes(value?: Dayjs | null): number | null {
  const time = pickerToTime(value);
  return time ? timeToMinutes(time) : null;
}

function confirmSaveWithConflicts(lines: string[]) {
  return new Promise<boolean>(resolve => {
    Modal.confirm({
      title: tr('workspace.calendar.form.confirm_title'),
      content: (
        <ul className="m-0 list-none space-y-1 p-0">
          {lines.map(line => (
            <li key={line} className="break-words">
              {line}
            </li>
          ))}
        </ul>
      ),
      okText: tr('workspace.calendar.form.confirm_ok'),
      cancelText: tr('common.cancel'),
      centered: true,
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

export interface EventFormModalProps {
  scope: CalendarScope;
  projectId?: string;
  /** Solo en el calendario del workspace. */
  workspace?: WorkspaceBoardContext;
  /** Evento que se edita; null para crear uno nuevo. */
  editing: CalendarEntry | null;
  /** Fecha inicial de un evento nuevo. */
  initialDate?: Dayjs;
  /** Hora de inicio (HH:mm) de un evento nuevo; cuenta como si la hubiera escrito la persona. */
  initialTime?: string;
  canCreateEvents: boolean;
  canEditEvents: boolean;
  viewerTimeZone?: string;
  onClose: () => void;
  onSave: (plan: TestPlan) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
}

/** El componente se monta al abrir el modal y se desmonta al cerrarlo: cada apertura empieza limpia. */
export function EventFormModal({
  scope,
  projectId,
  workspace,
  editing,
  initialDate,
  initialTime,
  canCreateEvents,
  canEditEvents,
  viewerTimeZone,
  onClose,
  onSave,
  onDelete,
}: EventFormModalProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [planForm] = Form.useForm();
  const editingPlan = editing?.plan ?? null;
  const isWorkspace = scope === 'workspace';
  const watchedProjectKey = Form.useWatch('projectKey', planForm) as string | undefined;
  // En el calendario del proyecto, el suyo; en el del workspace, el del evento o el elegido en el formulario.
  const activeProjectKey = isWorkspace ? (editingPlan?.projectId ?? watchedProjectKey) : projectId;
  const activeCalendarProject = isWorkspace
    ? workspace?.projects.find(project => project.key === activeProjectKey)
    : undefined;
  const projectArchived = Boolean(editing?.project?.archived);
  const access = getEventModalAccess({
    canCreate: canCreateEvents,
    canEdit: canEditEvents,
    isEditing: Boolean(editingPlan),
    projectArchived,
  });

  const { data: modulesData = [] } = useModules(activeProjectKey);
  const { data: sprintsData = [] } = useSprints(activeProjectKey);
  const projectContext = useProjectContext(isWorkspace ? undefined : projectId);
  const organizationDocumentId = isWorkspace
    ? workspace?.organizationDocumentId
    : projectContext.data?.organizationDocumentId;
  const projectDocumentId = isWorkspace ? activeCalendarProject?.documentId : projectContext.data?.documentId;
  // El directorio sale de la organización aunque aún no haya proyecto elegido.
  const directory = useParticipantDirectoryMembers(
    isWorkspace ? Boolean(organizationDocumentId) : !projectContext.isLoading,
    organizationDocumentId,
  );
  const selectableProjects = useMemo(
    () => (workspace?.projects ?? []).filter(project => !project.archived),
    [workspace?.projects],
  );
  const participantDirectoryMembers = useMemo(() => directory.data ?? [], [directory.data]);

  const touchedRef = useRef(false);
  const lastStartRef = useRef<number | null>(
    isValidTime(editing?.local.time)
      ? timeToMinutes(editing.local.time)
      : !editing && isValidTime(initialTime)
        ? timeToMinutes(initialTime)
        : null,
  );
  const saveLockRef = useRef(false);
  const mountedRef = useRef(true);
  const [isSaving, setIsSaving] = useState(false);
  const [zoneConfirmed, setZoneConfirmed] = useState(false);
  // Espejo de touchedRef para repintar los avisos; el ref sigue siendo el que lee el guardado.
  const [touched, setTouched] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const [savingContactName, setSavingContactName] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Una hora de inicio precargada propone el fin una hora después, como al escribirla.
  const initialEndTime =
    !editing && isValidTime(initialTime)
      ? nextEndAfterStartChange({ previousStart: null, nextStart: timeToMinutes(initialTime), end: null })
      : null;

  const initialValues = useMemo(() => {
    if (!editing) {
      return {
        projectKey: workspace?.preselectedProjectKey,
        eventType: CalendarEventType.TEST,
        scope: FunctionalityScope.TOTAL,
        priority: Priority.MEDIUM,
        testType: TestType.REGRESSION,
        date: initialDate ?? dayjs(),
        time: timeToPicker(initialTime),
        endTime: timeToPicker(initialEndTime === null ? null : minutesToTime(initialEndTime)),
        ownerSelection: [],
        attendeeList: [],
      };
    }
    return {
      ...editing.plan,
      date: dayjs(editing.local.date),
      time: timeToPicker(editing.local.time),
      endTime: timeToPicker(editing.local.endTime),
      ownerSelection: editing.plan.owner ? [editing.plan.owner] : [],
      attendeeList: splitPeople(editing.plan.attendees),
    };
    // Solo al abrir: los cambios posteriores del calendario no deben pisar lo que se escribe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedEventType =
    Form.useWatch('eventType', planForm) || editingPlan?.eventType || CalendarEventType.TEST;
  const watchedDate = Form.useWatch('date', planForm) as Dayjs | undefined;
  const watchedTime = Form.useWatch('time', planForm) as Dayjs | null | undefined;
  const watchedEndTime = Form.useWatch('endTime', planForm) as Dayjs | null | undefined;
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

  // --- Disponibilidad ---
  const startText = pickerToTime(watchedTime);
  const endText = pickerToTime(watchedEndTime);
  const dateText = watchedDate ? watchedDate.format(DATE_FORMAT) : undefined;
  const selectedPeople = useMemo(
    () => resolveSelectedPeople([...(watchedOwnerSelection ?? []), ...(watchedAttendeeList ?? [])], participantDirectoryMembers),
    [watchedOwnerSelection, watchedAttendeeList, participantDirectoryMembers],
  );
  const buildSlot = (date?: string, time?: string, endTime?: string): AvailabilitySlot | null =>
    date && time && viewerTimeZone && projectDocumentId
      ? {
          projectDocumentId,
          date,
          time,
          endTime: endTime && validateEndTime(time, endTime) === null ? endTime : undefined,
          timezone: viewerTimeZone,
          excludeEvent: editingPlan?.id,
        }
      : null;
  const slot = useMemo(
    () => buildSlot(dateText, startText, endText),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dateText, startText, endText, viewerTimeZone, projectDocumentId, editingPlan?.id],
  );
  const availabilityActive =
    access.canSubmit && selectedEventType !== CalendarEventType.REMINDER && slot !== null && directory.isSuccess;
  const peopleToCheck = useMemo(
    () =>
      choosePeopleToCheck(
        participantDirectoryMembers.map(member => String(member.id)),
        selectedPeople.flatMap(person => (person.id ? [person.id] : [])),
      ),
    [participantDirectoryMembers, selectedPeople],
  );
  const availability = useEventAvailability({ enabled: availabilityActive, slot, people: peopleToCheck });
  const busyNotes = useMemo(() => buildBusyNotes(availability.data, viewerTimeZone), [availability.data, viewerTimeZone]);
  const conflictLines = useMemo(
    () => buildConflictLines(selectedPeople, availability.data, viewerTimeZone),
    [selectedPeople, availability.data, viewerTimeZone],
  );
  const uncheckedNames = availabilityActive
    ? selectedPeople.filter(person => !person.id).map(person => person.name)
    : [];
  const getOptionNote = (option: { member?: { id: string } }) =>
    option.member ? busyNotes.get(String(option.member.id)) : undefined;

  // --- Hora ---
  const handleValuesChange = (changed: Record<string, unknown>) => {
    // Sprint y módulos son del proyecto: al cambiarlo se vacían; el resto se conserva.
    if ('projectKey' in changed) planForm.setFieldsValue({ sprint: undefined, impactModules: [] });
    if ('date' in changed || 'endTime' in changed || 'time' in changed) {
      touchedRef.current = true;
      setTouched(true);
    }
    if (!('time' in changed)) return;

    const nextStart = pickerToMinutes(changed.time as Dayjs | null | undefined);
    const nextEnd = nextEndAfterStartChange({
      previousStart: lastStartRef.current,
      nextStart,
      end: pickerToMinutes(planForm.getFieldValue('endTime') as Dayjs | null | undefined),
    });
    lastStartRef.current = nextStart;
    planForm.setFieldValue('endTime', nextEnd === null ? null : timeToPicker(minutesToTime(nextEnd)));
    if (nextEnd !== null) void planForm.validateFields(['endTime']).catch(() => undefined);
  };

  const referenceDate = watchedDate ? watchedDate.toDate() : new Date();
  const zoneLabel = viewerTimeZone ? formatTimeZoneLabel(viewerTimeZone, referenceDate) : '';
  const zoneNotice = resolveZoneNotice({
    isEditing: Boolean(editingPlan),
    eventTime: editingPlan?.time,
    eventTimezone: editingPlan?.timezone,
    canSubmit: access.canSubmit,
    hasViewerZone: Boolean(viewerTimeZone),
    zoneConfirmed,
    touched,
    formHasTime: Boolean(watchedTime),
  });
  const originalTimeText =
    editing?.local.converted && editing.local.original.time
      ? `${editing.local.original.date !== editing.local.date ? `${formatShortDay(editing.local.original.date)}, ` : ''}${formatTimeRangeLabel(
          editing.local.original.time,
          editing.local.original.endTime,
        )}${editing.local.original.timezone ? `, ${formatTimeZoneLabel(editing.local.original.timezone, referenceDate)}` : ''}`
      : '';

  // --- Eliminar ---
  const handleDeleteEvent = () => {
    if (!editingPlan || !access.canDelete) return;

    Modal.confirm({
      title: t('workspace.calendar.form.delete_title'),
      content: t('workspace.calendar.form.delete_content'),
      okText: t('common.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common.cancel'),
      centered: true,
      onOk: async () => {
        try {
          await onDelete(editingPlan.id);
          message.success(t('workspace.calendar.form.deleted'));
          onClose();
        } catch (error) {
          console.error('Event delete failed:', error);
          message.error(t('workspace.calendar.form.delete_failed'));
        }
      },
    });
  };

  // --- Guardar ---
  const handleSaveEvent = async () => {
    if (saveLockRef.current || !access.canSubmit) return;

    let values;
    try {
      values = await planForm.validateFields();
    } catch {
      return;
    }

    saveLockRef.current = true;
    setIsSaving(true);
    try {
      const eventType = values.eventType as CalendarEventType;
      const nextIsTestEvent = eventType === CalendarEventType.TEST;
      const ownerNames = ((values.ownerSelection as string[] | undefined) ?? []).map(item => item.trim()).filter(Boolean);
      const attendeeNames = ((values.attendeeList as string[] | undefined) ?? []).map(item => item.trim()).filter(Boolean);

      const timeFields = resolveEventTimeFields({
        editing: editingPlan
          ? { date: editingPlan.date, time: editingPlan.time, endTime: editingPlan.endTime, timezone: editingPlan.timezone }
          : null,
        touched: touchedRef.current,
        zoneConfirmed,
        form: {
          date: (values.date as Dayjs).format(DATE_FORMAT),
          time: pickerToTime(values.time as Dayjs | null),
          endTime: pickerToTime(values.endTime as Dayjs | null),
        },
        viewerTimeZone,
      });

      const peopleIds = resolveEventPeopleIds({
        ownerNames,
        attendeeNames,
        members: participantDirectoryMembers,
        directoryLoaded: directory.isSuccess,
        editing: editingPlan,
      });
      // Si el texto no cambió se reenvía tal cual estaba guardado, para que la API no lo vea como un cambio.
      const ownerText =
        editingPlan && isSamePeopleList(ownerNames.slice(0, 1), editingPlan.owner ? [editingPlan.owner] : [])
          ? editingPlan.owner
          : ownerNames[0];
      const attendeesText =
        editingPlan && isSamePeopleList(attendeeNames, splitPeople(editingPlan.attendees))
          ? editingPlan.attendees
          : attendeeNames.join(', ') || undefined;

      const payload: TestPlan = {
        id: editingPlan?.id || `plan-${Date.now()}`,
        projectId: editingPlan?.projectId || activeProjectKey || '',
        eventType,
        title: values.title,
        date: timeFields.date,
        time: timeFields.time,
        endTime: timeFields.endTime,
        timezone: timeFields.timezone,
        description: values.description,
        owner: ownerText || undefined,
        ownerId: peopleIds.ownerId,
        attendees: attendeesText || undefined,
        attendeeIds: peopleIds.attendeeIds,
        scope: nextIsTestEvent ? values.scope : undefined,
        impactModules: nextIsTestEvent ? values.impactModules || [] : undefined,
        sprint: nextIsTestEvent ? values.sprint : undefined,
        testType: nextIsTestEvent ? values.testType : undefined,
        priority: nextIsTestEvent ? values.priority : undefined,
        jiraId: nextIsTestEvent ? values.jiraId?.trim() || undefined : undefined,
      };

      // Nueva comprobación con los valores finales. Un fallo no bloquea el guardado.
      const peopleChanged =
        !editingPlan ||
        !isSamePeopleList(ownerNames.slice(0, 1), editingPlan.owner ? [editingPlan.owner] : []) ||
        !isSamePeopleList(attendeeNames, splitPeople(editingPlan.attendees));
      const finalSlot = buildSlot(
        (values.date as Dayjs).format(DATE_FORMAT),
        pickerToTime(values.time as Dayjs | null),
        pickerToTime(values.endTime as Dayjs | null),
      );
      const finalPeople = resolveSelectedPeople([...ownerNames.slice(0, 1), ...attendeeNames], participantDirectoryMembers);
      const shouldCheck =
        eventType !== CalendarEventType.REMINDER &&
        finalSlot !== null &&
        finalPeople.some(person => person.id) &&
        directory.isSuccess &&
        (touchedRef.current || peopleChanged);
      if (shouldCheck && finalSlot) {
        const check = await checkAvailabilityForSave({
          slot: finalSlot,
          selected: finalPeople,
          timeZone: viewerTimeZone,
          fetcher: getEventAvailability,
        });
        if (!mountedRef.current) return;
        setCheckFailed(check.status === 'failed');
        if (check.status === 'ok' && check.lines.length > 0 && !(await confirmSaveWithConflicts(check.lines))) return;
        if (!mountedRef.current) return;
      }

      try {
        await onSave(payload);
        message.success(editingPlan ? t('workspace.calendar.form.updated') : t('workspace.calendar.form.saved'));
        onClose();
      } catch (error) {
        console.error('Event save failed:', error);
        message.error(t('workspace.calendar.form.save_failed'));
      }
    } finally {
      saveLockRef.current = false;
      if (mountedRef.current) setIsSaving(false);
    }
  };

  const handleSaveContact = async (name: string) => {
    if (!canEditEvents || savingContactName) return;
    setSavingContactName(name);
    try {
      await createExternalParticipant({
        name,
        organizationDocumentId,
        sourceProjectDocumentId: projectDocumentId,
      });
      await queryClient.invalidateQueries({ queryKey: ['participant-directory-members'] });
      message.success(t('workspace.calendar.form.contact_saved'));
    } catch (error) {
      console.error('Contact save failed:', error);
      message.error(t('workspace.calendar.form.contact_failed'));
    } finally {
      if (mountedRef.current) setSavingContactName(null);
    }
  };

  return (
    <Modal
      title={
        <span className="text-xl font-bold text-slate-800">
          {access.readOnly ? t('workspace.calendar.form.title_detail') : editingPlan ? t('workspace.calendar.form.title_edit') : t('workspace.calendar.form.title_create')}
        </span>
      }
      open
      onCancel={() => {
        if (!saveLockRef.current) onClose();
      }}
      width={760}
      centered
      footer={
        access.readOnly
          ? [
              <Button key="close" onClick={onClose}>
                {t('workspace.calendar.form.close')}
              </Button>,
            ]
          : [
              <Button key="cancel" onClick={onClose} disabled={isSaving}>
                {t('common.cancel')}
              </Button>,
              access.canDelete ? (
                <Button key="delete" danger icon={<DeleteOutlined />} onClick={handleDeleteEvent} disabled={isSaving}>
                  {t('common.delete')}
                </Button>
              ) : null,
              <Button key="ok" type="primary" loading={isSaving} onClick={handleSaveEvent}>
                {editingPlan ? t('workspace.calendar.form.save_changes') : t('workspace.calendar.form.save_event')}
              </Button>,
            ]
      }
    >
      <Form
        form={planForm}
        layout="vertical"
        className="mt-4"
        disabled={access.readOnly}
        initialValues={initialValues}
        onValuesChange={handleValuesChange}
      >
        {isWorkspace &&
          (editing ? (
            <Form.Item label={t('workspace.calendar.form.project')}>
              <div className="flex min-h-11 min-w-0 items-center gap-2 text-sm text-qa-text">
                {editing.project && <ProjectDot marker={editing.project.marker} />}
                <span className="min-w-0 break-words font-medium">{editing.project?.name ?? editing.plan.projectId}</span>
              </div>
              {projectArchived && (
                <p className="m-0 text-xs text-qa-secondary">
                  {t('workspace.calendar.form.archived_readonly')}
                </p>
              )}
            </Form.Item>
          ) : (
            <Form.Item
              name="projectKey"
              label={t('workspace.calendar.form.project')}
              rules={[{ required: true, message: t('workspace.calendar.form.project_required') }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                placeholder={t('workspace.calendar.form.project_required')}
                className="!h-11 rounded-lg"
                options={selectableProjects.map(project => ({ value: project.key, label: project.name, project }))}
                optionRender={option => (
                  <span className="flex min-w-0 items-center gap-2">
                    <ProjectDot marker={option.data.project.marker} />
                    <span className="min-w-0 truncate">{option.data.project.name}</span>
                  </span>
                )}
              />
            </Form.Item>
          ))}

        <Row gutter={16}>
          <Col xs={24} sm={14}>
            <Form.Item name="title" label={t('workspace.calendar.form.f_title')} rules={[{ required: true }]}>
              <Input placeholder={t('workspace.calendar.form.f_title_ph')} className="h-10 rounded-lg" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item name="eventType" label={t('workspace.calendar.form.f_type')} rules={[{ required: true }]}>
              <Select
                className="h-10 rounded-lg"
                options={Object.values(CalendarEventType).map(type => ({
                  label: labelCalendarEventType(type, t),
                  value: type,
                }))}
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={8}>
            <Form.Item name="date" label={t('workspace.calendar.form.f_date')} rules={[{ required: true }]}>
              <DatePicker className="w-full !h-11 rounded-lg" />
            </Form.Item>
          </Col>
          <Col xs={12} sm={8}>
            <Form.Item name="time" label={t('workspace.calendar.form.f_start')}>
              <TimePicker
                className="w-full !h-11 rounded-lg"
                format="HH:mm"
                classNames={{ popup: { root: 'calendar-time-picker-popup' } }}
              />
            </Form.Item>
          </Col>
          <Col xs={12} sm={8}>
            <Form.Item
              name="endTime"
              label={t('workspace.calendar.form.f_end')}
              dependencies={['time']}
              rules={[
                {
                  validator: (_rule, value: Dayjs | null | undefined) => {
                    if (editingPlan && !touchedRef.current) return Promise.resolve();
                    const error = validateEndTime(
                      pickerToTime(planForm.getFieldValue('time') as Dayjs | null),
                      pickerToTime(value),
                    );
                    return error ? Promise.reject(new Error(error)) : Promise.resolve();
                  },
                },
              ]}
            >
              <TimePicker
                className="w-full !h-11 rounded-lg"
                format="HH:mm"
                disabled={access.readOnly || !watchedTime}
                classNames={{ popup: { root: 'calendar-time-picker-popup' } }}
              />
            </Form.Item>
          </Col>
        </Row>
        {zoneNotice.showZoneLine && zoneLabel && (
          <p className="-mt-2 mb-4 break-words text-xs text-qa-secondary">
            {t('workspace.calendar.form.zone_line', { zone: capitalize(zoneLabel) })}
          </p>
        )}
        {originalTimeText && (
          <p className="-mt-2 mb-4 break-words text-xs text-qa-secondary">
            {t('workspace.calendar.form.original_time', { time: originalTimeText })}
          </p>
        )}
        {zoneNotice.note && (
          <Alert
            type="warning"
            showIcon
            className="mb-4"
            title={t('workspace.calendar.form.zone_alert')}
            description={
              zoneNotice.note === 'info' ? (
                <span>{t('workspace.calendar.form.zone_info')}</span>
              ) : zoneNotice.note === 'will-save' ? (
                <span>{t('workspace.calendar.form.zone_will_save', { zone: zoneLabel })}</span>
              ) : (
                <div className="flex flex-col items-start gap-2">
                  <span>{t('workspace.calendar.form.zone_confirm_text')}</span>
                  <Button className="!h-11" onClick={() => setZoneConfirmed(true)}>
                    {t('workspace.calendar.form.zone_confirm_button')}
                  </Button>
                </div>
              )
            }
          />
        )}

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name="ownerSelection" label={t('workspace.calendar.form.owner')}>
              <ParticipantSelect
                members={participantDirectoryMembers}
                valueField="fullName"
                multiple
                allowCustomOptions
                placeholder={t('workspace.calendar.form.owner_ph')}
                extraOptions={ownerExtraOptions}
                getOptionNote={getOptionNote}
                onChange={values => planForm.setFieldValue('ownerSelection', values.slice(-1))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="attendeeList" label={t('workspace.calendar.form.attendees')}>
              <ParticipantSelect
                members={participantDirectoryMembers}
                valueField="fullName"
                multiple
                allowCustomOptions
                placeholder={t('workspace.calendar.form.attendees_ph')}
                extraOptions={attendeeExtraOptions}
                getOptionNote={getOptionNote}
              />
            </Form.Item>
          </Col>
        </Row>
        <AvailabilityNotice
          conflictLines={conflictLines}
          uncheckedNames={uncheckedNames}
          failed={availability.isError || checkFailed}
          canSaveContacts={canEditEvents}
          savingContactName={savingContactName}
          onSaveContact={name => void handleSaveContact(name)}
        />

        {isTestEvent ? (
          <>
            <Divider className="!mt-2 !mb-5" />
            <Row gutter={16}>
              <Col xs={24} sm={8}>
                <Form.Item name="scope" label={t('workspace.calendar.form.scope')} rules={[{ required: true }]}>
                  <Select
                    options={Object.values(FunctionalityScope).map(value => ({
                      label: labelFunctionalityScope(value, t),
                      value,
                    }))}
                    className="h-10 rounded-lg"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={16}>
                <Form.Item name="impactModules" label={t('workspace.calendar.form.impact_modules')} rules={[{ required: true }]}>
                  <Select
                    mode="multiple"
                    disabled={!activeProjectKey ? true : undefined}
                    placeholder={t('workspace.calendar.form.select_modules')}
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
                    disabled={!activeProjectKey ? true : undefined}
                    placeholder={t('workspace.calendar.form.select_sprint')}
                    className="h-10 rounded-lg"
                    options={sprintsData.map(sprint => ({
                      label: sprint.name,
                      value: sprint.name,
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="testType" label={t('workspace.calendar.form.test_type')} rules={[{ required: true }]}>
                  <Select
                    options={Object.values(TestType).map(type => ({
                      label: labelTestType(type, t),
                      value: type,
                    }))}
                    className="h-10 rounded-lg"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="priority" label={t('workspace.calendar.form.priority')} rules={[{ required: true }]}>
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

            <Form.Item name="jiraId" label={t('workspace.calendar.form.jira')}>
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
                  {t('workspace.calendar.form.ops_title')}
                </Text>
                <Paragraph type="secondary" className="!mb-0 text-sm">
                  {t('workspace.calendar.form.ops_text')}
                </Paragraph>
              </div>
            </div>
          </Card>
        )}

        <Form.Item name="description" label={t('workspace.calendar.form.description')} rules={[{ required: true }]}>
          <VoiceTextArea
            voiceSessionKey={`${activeProjectKey}:${editingPlan?.id || 'new'}:true`}
            rows={4}
            placeholder={
              isTestEvent
                ? t('workspace.calendar.form.desc_ph_test')
                : t('workspace.calendar.form.desc_ph_other')
            }
            className="rounded-lg"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
