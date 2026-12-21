import { ExecutionStatus, type PublicUatSessionSummary } from '../../../types';
import { localeFor, tr } from '../../../i18n/format';

/** Presentation only: execution, public access and editing are independent axes. */
export function describePublicUatSession(session: PublicUatSessionSummary | null | undefined, status: ExecutionStatus) {
  const execution = status === ExecutionStatus.FINAL ? tr('execution.lifecycle.executionFinished') : tr('execution.lifecycle.executionInProgress');
  if (!session || session.status === 'draft') return { execution, access: tr('execution.lifecycle.accessInactive'), editing: tr('execution.lifecycle.editingUnavailable') };
  if (session.status === 'revoked' || session.revokedAt) {
    return { execution, access: tr('execution.lifecycle.accessRevoked'), editing: tr('execution.lifecycle.editingRevoked') };
  }
  // Be conservative for malformed persisted dates; Date.parse alone rolls impossible days forward.
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(session.expiresAt || '');
  const [year, month, day, hour, minute, second, offsetHour, offsetMinute] = parts?.slice(1).map(value => Number(value || 0)) || [];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const maxDay = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  const timestamp = Date.parse(session.expiresAt || '');
  const validExpiry = Boolean(parts && parts[0] === session.expiresAt && month >= 1 && month <= 12 && day >= 1 && day <= maxDay &&
    hour <= 23 && minute <= 59 && second <= 59 && offsetHour <= 23 && offsetMinute <= 59 && Number.isFinite(timestamp));
  const expired = validExpiry && (session.status === 'expired' || timestamp <= Date.now());
  const access = !validExpiry ? tr('execution.lifecycle.accessUnknownExpiry')
    : expired ? tr('execution.lifecycle.accessExpired')
    : tr('execution.lifecycle.accessValidUntil', { date: new Date(timestamp).toLocaleString(localeFor('es-ES')) });
  const permissions = [session?.allowResultEditing, session?.allowEvidenceUpload, session?.allowCommentEditing];
  const allowed = permissions.filter(value => value !== false).length;
  const editing = session?.status === 'completed' || session?.completionLocked
    ? tr('execution.lifecycle.editingLocked')
    : expired ? tr('execution.lifecycle.editingExpired')
    : !validExpiry ? tr('execution.lifecycle.editingUnavailable')
    : allowed === 0 ? tr('execution.lifecycle.editingNotAllowed')
    : allowed < 3 ? tr('execution.lifecycle.editingLimited') : tr('execution.lifecycle.editingAllowed');
  return { execution, access, editing };
}

type SessionTiming = { status: PublicUatSessionSummary['status']; expiresAt?: string | null };
export function isPublicUatSessionExpired(session?: SessionTiming | null) {
  return Boolean(session?.expiresAt && Date.parse(session.expiresAt) <= Date.now());
}

/** Completion and revocation are lifecycle states, not erased by elapsed time. */
export function canReopenPublicUatSession(session?: PublicUatSessionSummary | null) {
  return Boolean(session && session.status !== 'revoked' && !session.revokedAt && session.status !== 'draft' &&
    (session.status === 'completed' || session.status === 'expired' || session.completionLocked || isPublicUatSessionExpired(session)));
}

export function effectivePublicUatSessionStatus(session: SessionTiming) {
  return session.status === 'active' && isPublicUatSessionExpired(session) ? 'expired' : session.status;
}
