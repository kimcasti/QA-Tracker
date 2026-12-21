import { Button, Form, Input, InputNumber, Select, Typography } from 'antd';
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
  const code = normalizeCurrencyCode(currency) ?? DEFAULT_CURRENCY;
  const format = (value: number) => formatAmountWithCurrencyCode(value, code);

  return (
    <section aria-labelledby="proposal-billing-phases-label" className="mb-2">
      <span id="proposal-billing-phases-label" className="text-sm font-medium text-qa-text">
        Fases de servicios y facturación
      </span>
      <p className="mb-3 mt-1 text-sm text-qa-secondary">
        Opcional. Los importes se expresan en la moneda de la propuesta ({code}).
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
                    <Input placeholder="Nombre de la fase" aria-label="Nombre de la fase" />
                  </Form.Item>
                  {!disabled ? (
                    <Button
                      type="text"
                      icon={<DeleteOutlined />}
                      onClick={() => removePhase(phaseField.name)}
                      aria-label="Quitar fase"
                    />
                  ) : null}
                </div>
                <Form.Item name={[phaseField.name, 'description']} className="!mb-0 !mt-2">
                  <Input.TextArea
                    autoSize={{ minRows: 1, maxRows: 3 }}
                    placeholder="Descripción de la fase (opcional)"
                    aria-label="Descripción de la fase"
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
                              <Input placeholder="Servicio" aria-label="Nombre del servicio" />
                            </Form.Item>
                            <Form.Item
                              name={[serviceField.name, 'billingMode']}
                              className="!mb-0 min-w-0"
                              initialValue="monthly"
                            >
                              <Select options={BILLING_MODE_OPTIONS} aria-label="Modo de cobro" />
                            </Form.Item>
                            {!disabled ? (
                              <Button
                                type="text"
                                icon={<DeleteOutlined />}
                                onClick={() => removeService(serviceField.name)}
                                aria-label="Quitar servicio"
                              />
                            ) : null}
                          </div>
                          <Form.Item name={[serviceField.name, 'relatedProcesses']} className="!mb-0 !mt-2">
                            <Select
                              mode="tags"
                              open={false}
                              tokenSeparators={[',']}
                              placeholder="Procesos relacionados (escribe y pulsa Enter)"
                              aria-label="Procesos relacionados"
                            />
                          </Form.Item>
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Form.Item name={[serviceField.name, 'monthlyCost']} className="!mb-0">
                              <InputNumber
                                className="!w-full"
                                min={0}
                                controls={false}
                                prefix={code}
                                placeholder="Costo mensual"
                                aria-label="Costo mensual"
                              />
                            </Form.Item>
                            <Form.Item name={[serviceField.name, 'totalCost']} className="!mb-0">
                              <InputNumber
                                className="!w-full"
                                min={0}
                                controls={false}
                                prefix={code}
                                placeholder="Costo total"
                                aria-label="Costo total"
                              />
                            </Form.Item>
                          </div>
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <Form.Item name={[serviceField.name, 'supportReport', 'title']} className="!mb-0">
                              <Input placeholder="Informe de respaldo: título" aria-label="Título del informe" />
                            </Form.Item>
                            <Form.Item name={[serviceField.name, 'supportReport', 'summary']} className="!mb-0">
                              <Input placeholder="Resumen del informe" aria-label="Resumen del informe" />
                            </Form.Item>
                            <Form.Item
                              name={[serviceField.name, 'supportReport', 'referenceUrl']}
                              className="!mb-0"
                            >
                              <Input placeholder="URL de referencia" aria-label="URL del informe" />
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
                          Añadir servicio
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
                Añadir fase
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
              {summary.phaseCount} {summary.phaseCount === 1 ? 'fase' : 'fases'} · {summary.serviceCount}{' '}
              {summary.serviceCount === 1 ? 'servicio' : 'servicios'} · Mensual{' '}
              {format(summary.monthlyCost)} · Total {format(summary.totalCost)}
            </Text>
          );
        }}
      </Form.Item>
    </section>
  );
}
