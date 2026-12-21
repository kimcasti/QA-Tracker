import { Button, DatePicker, Segmented } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import {
  formatPeriodLabel,
  getDatePickerType,
  getNavLabels,
  type CalendarMode,
} from '../utils/calendarViews';

const MODE_KEYS: Array<{ labelKey: string; value: CalendarMode }> = [
  { labelKey: 'workspace.calendar.mode_month', value: 'month' },
  { labelKey: 'workspace.calendar.mode_week', value: 'week' },
  { labelKey: 'workspace.calendar.mode_day', value: 'day' },
  { labelKey: 'workspace.calendar.mode_agenda', value: 'agenda' },
  { labelKey: 'workspace.calendar.mode_year', value: 'year' },
];

/** Cabecera común a todas las vistas: vista, «Hoy», anterior/siguiente y salto de fecha. */
export function CalendarHeader({
  mode,
  date,
  onModeChange,
  onDateChange,
  onToday,
  onPrevious,
  onNext,
}: {
  mode: CalendarMode;
  date: Dayjs;
  onModeChange: (mode: CalendarMode) => void;
  onDateChange: (date: Dayjs) => void;
  onToday: () => void;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const { t } = useTranslation();
  const labels = getNavLabels(mode);
  const modeOptions = MODE_KEYS.map(option => ({ label: t(option.labelKey), value: option.value }));
  // Móvil: vista, fecha y luego Hoy con las flechas. Desde sm, todo en una línea si cabe.
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Segmented<CalendarMode>
        size="large"
        value={mode}
        options={modeOptions}
        onChange={onModeChange}
        aria-label={t('workspace.calendar.view_aria')}
        className="order-1 w-full max-w-full sm:order-none sm:w-auto max-sm:!text-[13px] max-sm:[&_.ant-segmented-item]:flex-auto max-sm:[&_.ant-segmented-item-label]:!px-1 [&_.ant-segmented-item-label]:!flex [&_.ant-segmented-item-label]:!min-h-11 [&_.ant-segmented-item-label]:items-center [&_.ant-segmented-item-label]:justify-center [&_.ant-segmented-item-label]:whitespace-nowrap"
      />
      <Button className="order-3 !h-11 flex-1 sm:order-none sm:flex-none" onClick={onToday}>
        {t('workspace.calendar.today')}
      </Button>
      {/* Anterior, fecha y siguiente no se separan desde sm; en móvil el grupo no existe y cada pieza se coloca por su order. */}
      <div className="contents sm:flex sm:items-center sm:gap-2">
        <Button
          className="order-4 !size-11 shrink-0 sm:order-none"
          icon={<LeftOutlined />}
          aria-label={labels.previous}
          onClick={onPrevious}
        />
        <DatePicker
          key={mode}
          className="order-2 !h-11 w-full min-w-0 sm:order-none sm:w-64"
          aria-label={t('workspace.calendar.pick_date')}
          picker={getDatePickerType(mode)}
          value={date}
          allowClear={false}
          inputReadOnly
          needConfirm={false}
          format={value => formatPeriodLabel(value, mode)}
          onChange={value => {
            if (value) onDateChange(value);
          }}
        />
        <Button
          className="order-5 !size-11 shrink-0 sm:order-none"
          icon={<RightOutlined />}
          aria-label={labels.next}
          onClick={onNext}
        />
      </div>
    </div>
  );
}
