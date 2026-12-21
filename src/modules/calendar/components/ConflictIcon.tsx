import { WarningOutlined } from '@ant-design/icons';
import { conflictIconLabel } from '../utils/conflicts';

/** Aviso de cruce de horario: icono con nombre accesible; el detalle va escrito aparte, nunca solo por color. */
export function ConflictIcon({ className = '' }: { className?: string }) {
  return <WarningOutlined role="img" aria-label={conflictIconLabel()} className={`shrink-0 !text-qa-danger ${className}`} />;
}
