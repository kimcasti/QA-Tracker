import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { availabilityUnavailableText, describeUnchecked } from '../utils/availability';

/**
 * Aviso bajo los campos de personas. La región vive siempre en el DOM (aria-live) para que los
 * lectores de pantalla anuncien los cambios, y reserva una altura mínima para no mover el formulario.
 */
export function AvailabilityNotice({
  conflictLines,
  uncheckedNames,
  failed,
  canSaveContacts,
  savingContactName,
  onSaveContact,
}: {
  conflictLines: string[];
  uncheckedNames: string[];
  failed: boolean;
  canSaveContacts: boolean;
  savingContactName: string | null;
  onSaveContact: (name: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div aria-live="polite" className="mb-4 min-h-5 space-y-2">
      {conflictLines.length > 0 && (
        <ul className="m-0 list-none space-y-1 rounded-xl border border-qa-warning bg-qa-warning/10 p-3 text-sm text-qa-text">
          {conflictLines.map(line => (
            <li key={line} className="break-words">
              {line}
            </li>
          ))}
        </ul>
      )}
      {uncheckedNames.length > 0 && (
        <div className="rounded-xl border border-qa-border bg-qa-bg p-3 text-sm text-qa-text">
          <p className="m-0 break-words">{describeUnchecked(uncheckedNames)}</p>
          {canSaveContacts && (
            <div className="mt-2 flex flex-wrap gap-2">
              {uncheckedNames.map(name => (
                <Button
                  key={name}
                  className="!h-11"
                  loading={savingContactName === name}
                  disabled={savingContactName !== null && savingContactName !== name}
                  onClick={() => onSaveContact(name)}
                >
                  {uncheckedNames.length === 1 ? t('workspace.calendar.save_contact') : t('workspace.calendar.save_contact_named', { name })}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
      {failed && <p className="m-0 text-xs text-qa-secondary">{availabilityUnavailableText()}</p>}
    </div>
  );
}
