import { tr } from '../../../i18n/format';
import { message } from 'antd';
import { Http, toApiError } from '../../../config/http';

type UpgradeRequestInput = {
  requestedPlan: 'growth' | 'enterprise';
  source: string;
  currentCount?: number | null;
  limitValue?: number | null;
  notes?: string | null;
};

export const UPGRADE_NOTICE_DURATION_SECONDS = 8;
const UPGRADE_NOTICE_KEY = 'upgrade-request-sent';
const RENEWAL_SOURCE = 'plan-expiry-notice';

// Aviso de éxito de la solicitud: la persona vuelve desde la pestaña de WhatsApp y debe verlo.
export function getUpgradeRequestNotice(source: string) {
  return {
    key: UPGRADE_NOTICE_KEY,
    duration: UPGRADE_NOTICE_DURATION_SECONDS,
    content:
      source === RENEWAL_SOURCE
        ? tr('apiErrors.service.renewalRequestSent')
        : tr('apiErrors.service.upgradeRequestSent'),
  };
}

function openUrl(url: string) {
  const popup = window.open(url, '_blank', 'noopener,noreferrer');

  if (!popup) {
    window.location.href = url;
  }
}

function openPendingTab() {
  const popup = window.open('about:blank', '_blank');

  if (!popup) {
    return null;
  }

  try {
    popup.opener = null;
    popup.document.title = tr('apiErrors.service.openingWhatsapp');
    popup.document.body.innerHTML =
      `<div style="font-family: Arial, sans-serif; padding: 24px; color: #0f172a;">${tr('apiErrors.service.connectingWhatsapp')}</div>`;
  } catch {
    // If the browser restricts document access here, we still keep the popup handle.
  }

  return popup;
}

export async function requestUpgrade(input: UpgradeRequestInput) {
  try {
    const response = await Http.post('/api/billing/upgrade-request', {
      data: {
        requestedPlan: input.requestedPlan,
        source: input.source,
        currentCount: input.currentCount ?? null,
        limitValue: input.limitValue ?? null,
        notes: input.notes ?? null,
      },
    });

    return response.data?.data;
  } catch (error) {
    throw new Error(toApiError(error).message);
  }
}

export async function startUpgradeRequestFlow(input: UpgradeRequestInput & { contactUrl: string }) {
  const pendingTab = openPendingTab();

  try {
    await requestUpgrade(input);
    message.success(getUpgradeRequestNotice(input.source));

    if (pendingTab) {
      pendingTab.location.replace(input.contactUrl);
      return;
    }

    openUrl(input.contactUrl);
  } catch (error) {
    pendingTab?.close();
    throw error;
  }
}
