import { Button, DatePicker, Segmented } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import {
  formatPeriodLabel,
  getDatePickerType,
  getNavLabels,
  type CalendarMode,
} from '../utils/calendarViews';

const MODE_OPTIONS: Array<{ label: string; value: CalendarMode }> = [
  { label: 'Mes', value: 'month' },
  { label: 'Semana', value: 'week' },
  { label: 'Día', value: 'day' },
  { label: 'Agenda', value: 'agenda' },
  { label: 'Año', value: 'year' },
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
  const labels = getNavLabels(mode);
  // Móvil: vista, fecha y luego Hoy con las flechas. Desde sm, todo en una línea si cabe.
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Segmented<CalendarMode>
        size="large"
        value={mode}
        options={MODE_OPTIONS}
        onChange={onModeChange}
        aria-label="Vista del calendario"
        className="order-1 w-full max-w-full sm:order-none sm:w-auto max-sm:!text-[13px] max-sm:[&_.ant-segmented-item]:flex-auto max-sm:[&_.ant-segmented-item-label]:!px-1 [&_.ant-segmented-item-label]:!flex [&_.ant-segmented-item-label]:!min-h-11 [&_.ant-segmented-item-label]:items-center [&_.ant-segmented-item-label]:justify-center [&_.ant-segmented-item-label]:whitespace-nowrap"
      />
      <Button className="order-3 !h-11 flex-1 sm:order-none sm:flex-none" onClick={onToday}>
        Hoy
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
          aria-label="Elegir fecha"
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
