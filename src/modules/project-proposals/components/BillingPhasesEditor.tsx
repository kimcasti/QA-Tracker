import { Button, Form, Input, InputNumber, Select, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { ProjectServiceBillingPhase } from '../../../types';
import { BILLING_MODE_OPTIONS, summarizeServiceBillingPhases } from '../utils/billingPhases';
import { DEFAULT_CURRENCY, formatAmountWithCurrencyCode, normalizeCurrencyCode } from '../utils/currency';

const { Text } = Typography;

export const BILLING_PHASES_FIELD = 'serviceBillingPhases';

type Props = {
  /** Moneda de la propuesta (texto libre del formulario): se usa para mostrar los importes. */
  currency?: string | null;
  disabled?: boolean;
};

/**
 * Editor de fases de servicios y facturación para un `Form` de Ant Design. Guarda las fases en el
 * campo `serviceBillingPhases`; al enviar, pásalas por `normalizeProjectServiceBillingPhases`.
 */
export function BillingPhasesEditor({ currency, disabled = false }: Props) {
  const { t } = useTranslation();
  const code = normalizeCurrencyCode(currency) ?? DEFAULT_CURRENCY;
  const format = (value: number) => formatAmountWithCurrencyCode(value, code);

  return (
    <section aria-labelledby="proposal-billing-phases-label" className="mb-2">
      <span id="proposal-billing-phases-label" className="text-sm font-medium text-qa-text">
        {t('project.proposals.phases.title')}
      </span>
      <p className="mb-3 mt-1 text-sm text-qa-secondary">
        {t('project.proposals.phases.hint', { code })}
      </p>

      <Form.List name={BILLING_PHASES_FIELD}>
        {(phaseFields, { add: addPhase, remove: removePhase }) => (
          <div className="flex flex-col gap-3">
            {phaseFields.map(phaseField => (
              <div
                key={phaseField.key}
                className="min-w-0 rounded-xl border border-qa-border bg-qa-card p-3 sm:p-4"
              >
                <div className="grid min-w-0 grid-cols-1 items-start gap-2 md:grid-cols-[minmax(0,1fr)_auto]">
                  <Form.Item name={[phaseField.name, 'phaseName']} className="!mb-0 min-w-0">
                    <Input placeholder={t('project.proposals.phases.phase_name')} aria-label={t('project.proposals.phases.phase_name')} />
                  </Form.Item>
                  {!disabled ? (
                    <Button
                      type="text"
                      icon={<DeleteOutlined />}
                      onClick={() => removePhase(phaseField.name)}
                      aria-label={t('project.proposals.phases.remove_phase')}
                    />
                  ) : null}
                </div>
                <Form.Item name={[phaseField.name, 'description']} className="!mb-0 !mt-2">
                  <Input.TextArea
                    autoSize={{ minRows: 1, maxRows: 3 }}
                    placeholder={t('project.proposals.phases.phase_description_optional')}
                    aria-label={t('project.proposals.phases.phase_description')}
                  />
                </Form.Item>

                <Form.List name={[phaseField.name, 'services']}>
                  {(serviceFields, { add: addService, remove: removeService }) => (
                    <div className="mt-3 flex flex-col gap-3 border-t border-qa-border pt-3">
                      {serviceFields.map(serviceField => (
                        <div
                          key={serviceField.key}
                          className="min-w-0 rounded-lg border border-qa-border p-3"
                        >
                          <div className="grid min-w-0 grid-cols-1 items-start gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,10rem)_auto]">
                            <Form.Item name={[serviceField.name, 'serviceName']} className="!mb-0 min-w-0">
                              <Input placeholder={t('project.proposals.phases.service')} aria-label={t('project.proposals.phases.service_name')} />
                            </Form.Item>
                            <Form.Item
                              name={[serviceField.name, 'billingMode']}
                              className="!mb-0 min-w-0"
                              initialValue="monthly"
                            >
                              <Select options={BILLING_MODE_OPTIONS} aria-label={t('project.proposals.phases.billing_mode')} />
                            </Form.Item>
                            {!disabled ? (
                              <Button
                                type="text"
                                icon={<DeleteOutlined />}
                                onClick={() => removeService(serviceField.name)}
                                aria-label={t('project.proposals.phases.remove_service')}
                              />
                            ) : null}
                          </div>
                          <Form.Item name={[serviceField.name, 'relatedProcesses']} className="!mb-0 !mt-2">
                            <Select
                              mode="tags"
                              open={false}
                              tokenSeparators={[',']}
                              placeholder={t('project.proposals.phases.related_processes_hint')}
                              aria-label={t('project.proposals.phases.related_processes')}
                            />
                          </Form.Item>
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Form.Item name={[serviceField.name, 'monthlyCost']} className="!mb-0">
                              <InputNumber
                                className="!w-full"
                                min={0}
                                controls={false}
                                prefix={code}
                                placeholder={t('project.proposals.phases.monthly_cost')}
                                aria-label={t('project.proposals.phases.monthly_cost')}
                              />
                            </Form.Item>
                            <Form.Item name={[serviceField.name, 'totalCost']} className="!mb-0">
                              <InputNumber
                                className="!w-full"
                                min={0}
                                controls={false}
                                prefix={code}
                                placeholder={t('project.proposals.phases.total_cost')}
                                aria-label={t('project.proposals.phases.total_cost')}
                              />
                            </Form.Item>
                          </div>
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <Form.Item name={[serviceField.name, 'supportReport', 'title']} className="!mb-0">
                              <Input placeholder={t('project.proposals.phases.report_title_placeholder')} aria-label={t('project.proposals.phases.report_title')} />
                            </Form.Item>
                            <Form.Item name={[serviceField.name, 'supportReport', 'summary']} className="!mb-0">
                              <Input placeholder={t('project.proposals.phases.report_summary')} aria-label={t('project.proposals.phases.report_summary')} />
                            </Form.Item>
                            <Form.Item
                              name={[serviceField.name, 'supportReport', 'referenceUrl']}
                              className="!mb-0"
                            >
                              <Input placeholder={t('project.proposals.phases.report_url_placeholder')} aria-label={t('project.proposals.phases.report_url')} />
                            </Form.Item>
                          </div>
                        </div>
                      ))}
                      {!disabled ? (
                        <Button
                          type="link"
                          icon={<PlusOutlined />}
                          onClick={() =>
                            addService({ serviceName: '', relatedProcesses: [], billingMode: 'monthly' })
                          }
                          className="self-start !px-0"
                        >
                          {t('project.proposals.phases.add_service')}
                        </Button>
                      ) : null}
                    </div>
                  )}
                </Form.List>
              </div>
            ))}
            {!disabled ? (
              <Button
                type="dashed"
                icon={<PlusOutlined />}
                onClick={() => addPhase({ phaseName: '', description: '', services: [] })}
                className="self-start"
              >
                {t('project.proposals.phases.add_phase')}
              </Button>
            ) : null}
          </div>
        )}
      </Form.List>

      <Form.Item noStyle shouldUpdate>
        {({ getFieldValue }) => {
          const summary = summarizeServiceBillingPhases(
            getFieldValue(BILLING_PHASES_FIELD) as ProjectServiceBillingPhase[] | undefined,
          );
          if (summary.phaseCount === 0) return null;
          return (
            <Text type="secondary" className="mt-3 block text-sm">
              {t('project.proposals.phases.summary', {
                phases: t('project.proposals.phases.phases_count', { count: summary.phaseCount }),
                services: t('project.proposals.phases.services_count', { count: summary.serviceCount }),
                monthly: format(summary.monthlyCost),
                total: format(summary.totalCost),
              })}
            </Text>
          );
        }}
      </Form.Item>
    </section>
  );
}
