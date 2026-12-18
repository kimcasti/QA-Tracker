import { WarningOutlined } from '@ant-design/icons';
import { CONFLICT_ICON_LABEL } from '../utils/conflicts';

/** Aviso de cruce de horario: icono con nombre accesible; el detalle va escrito aparte, nunca solo por color. */
export function ConflictIcon({ className = '' }: { className?: string }) {
  return <WarningOutlined role="img" aria-label={CONFLICT_ICON_LABEL} className={`shrink-0 !text-qa-danger ${className}`} />;
}
