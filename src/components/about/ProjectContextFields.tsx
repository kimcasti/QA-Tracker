import { useContext } from 'react';
import { Button, Form } from 'antd';
import { useTranslation } from 'react-i18next';
import DisabledContext from 'antd/es/config-provider/DisabledContext';
import { NoFormStyle } from 'antd/es/form/context';
import { CheckOutlined, PlusOutlined } from '@ant-design/icons';
import VoiceTextArea from '../VoiceTextArea';
import ApplicationTypeSelect from './ApplicationTypeSelect';
import { DesignSystemFields } from './DesignSystemFields';
import { validateDesignSystemDraft, hasDesignSystemErrors, type DesignSystemDraft } from '../../services/designSystem';
import EditableLineList from './EditableLineList';
import {
  MAX_LINE_LENGTH,
  MAX_REQUIREMENTS,
  MAX_RULES_TEXT_LENGTH,
  REQUIREMENT_BLOCKS,
  isBlockActive,
  mergeContextLines,
  pendingRuleSuggestions,
  toggleBlock,
} from './projectContextLines';

interface ProjectContextFieldsProps {
  voiceSessionKey?: string;
}

const EMPTY: string[] = [];

export const DESIGN_SYSTEM_FIELD_ID = 'project-design-system-library';


/**
 * Control del formulario: el valor es un borrador. Se valida al salir del campo y al guardar (no al elegir
 * «Otra», para no marcar error antes de escribir); los errores se ven cuando la validación falla.
 */
function DesignSystemControl({ value, onChange, onBlur }: { value?: DesignSystemDraft; onChange?: (next: DesignSystemDraft) => void; onBlur?: () => void }) {
  const disabled = useContext(DisabledContext);
  const { status } = Form.Item.useStatus();
  const draft = value ?? { library: 'none' as const, version: '', customLibrary: '' };
  return (
    // NoFormStyle: el estado de error del Form.Item no debe pintar de rojo los campos que están bien; cada campo marca el suyo.
    <NoFormStyle status>
      <div onBlur={() => onBlur?.()}>
        <DesignSystemFields value={draft} onChange={next => { onChange?.(next); if (status === 'error') onBlur?.(); }} disabled={disabled}
          selectId={DESIGN_SYSTEM_FIELD_ID}
          errors={status === 'error' ? validateDesignSystemDraft(draft) : undefined} />
      </div>
    </NoFormStyle>
  );
}

export default function ProjectContextFields({ voiceSessionKey }: ProjectContextFieldsProps) {
  const { t } = useTranslation();
  const form = Form.useFormInstance();
  const disabled = useContext(DisabledContext);
  const requirements = (Form.useWatch('coreRequirements', form) as string[] | undefined) ?? EMPTY;
  const rules = (Form.useWatch('businessRules', form) as string[] | undefined) ?? EMPTY;
  const filledRequirements = requirements.filter(Boolean).length;
  const suggestions = disabled ? [] : pendingRuleSuggestions(requirements, rules);
  const requirementsFull = requirements.length >= MAX_REQUIREMENTS;

  const addRule = (rule: string) => {
    const current = (form.getFieldValue('businessRules') as string[] | undefined) ?? [];
    form.setFieldValue('businessRules', mergeContextLines(current.filter(Boolean), [rule]).lines);
  };

  return (
    <section aria-labelledby="project-context-title" className="mt-2 min-w-0 border-t border-qa-border pt-5">
      <h3 id="project-context-title" className="m-0 text-base font-semibold text-qa-text">
        {t('project.about.fields.ai_context')}
      </h3>
      <p className="mb-4 mt-1 text-sm text-qa-secondary">
        {t('project.about.fields.ai_context_hint')}
      </p>

      <div className="mb-2">
        <span id="project-application-type-label" className="text-sm font-medium text-qa-text">
          {t('project.about.summary.application_type')}
        </span>
      </div>
      <Form.Item
        name="applicationType"
        extra={disabled ? undefined : t('project.about.fields.application_type_hint')}
      >
        <ApplicationTypeSelect aria-labelledby="project-application-type-label" />
      </Form.Item>

      <div className="mb-2">
        <span id="project-design-system-label" className="text-sm font-medium text-qa-text">
          {t('project.about.summary.design_system')}
        </span>
      </div>
      <Form.Item
        name="designSystem"
        validateTrigger="onBlur"
        extra={t('project.about.fields.design_system_help')}
        rules={[
          {
            validator: (_rule, value?: DesignSystemDraft) =>
              !value || !hasDesignSystemErrors(validateDesignSystemDraft(value))
                ? Promise.resolve()
                : Promise.reject(new Error(t('project.about.fields.design_system_invalid'))),
          },
        ]}
      >
        <DesignSystemControl />
      </Form.Item>

      <Form.Item name="purpose" label={t('project.about.fields.purpose')}>
        <VoiceTextArea voiceSessionKey={voiceSessionKey} rows={4} />
      </Form.Item>

      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span id="project-requirements-label" className="text-sm font-medium text-qa-text">
          {t('project.about.health.core_requirements')}
        </span>
        <span className="text-sm tabular-nums text-qa-secondary" aria-live="polite">
          {t('project.about.fields.requirements_count', { filled: filledRequirements, max: MAX_REQUIREMENTS })}
        </span>
      </div>

      {disabled ? null : (
        <div className="mb-3 rounded-lg bg-qa-accent-soft p-3">
          <p className="m-0 text-sm font-medium text-qa-text">{t('project.about.summary.common_blocks')}</p>
          <p className="mb-2 mt-0.5 text-sm text-qa-secondary">{t('project.about.fields.block_hint')}</p>
          <div className="flex flex-wrap gap-2">
            {REQUIREMENT_BLOCKS.map(block => {
              const active = isBlockActive(block, requirements);
              return (
                <button
                  key={block.id}
                  type="button"
                  aria-pressed={active}
                  disabled={!active && requirementsFull}
                  onClick={() => {
                    const current = (form.getFieldValue('coreRequirements') as string[] | undefined) ?? [];
                    form.setFieldValue('coreRequirements', toggleBlock(block, current));
                  }}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm text-qa-text transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-8 ${
                    active ? 'border-qa-primary bg-qa-card font-medium' : 'border-qa-border bg-qa-card hover:border-qa-accent'
                  }`}
                >
                  {active ? <CheckOutlined aria-hidden="true" className="text-qa-primary" /> : <PlusOutlined aria-hidden="true" className="text-qa-secondary" />}
                  {block.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <Form.Item name="coreRequirements">
        <EditableLineList
          maxItems={MAX_REQUIREMENTS}
          maxLength={MAX_LINE_LENGTH}
          aria-labelledby="project-requirements-label"
          itemName={t('project.about.fields.requirement_noun')}
          emptyText={t('project.about.fields.requirements_empty')}
          addPlaceholder={t('project.about.fields.requirement_placeholder')}
          voiceSessionKey={voiceSessionKey ? `${voiceSessionKey}:requirements` : undefined}
        />
      </Form.Item>

      <div className="mb-2 mt-2">
        <span id="project-rules-label" className="text-sm font-medium text-qa-text">
          {t('project.about.health.business_rules')}
        </span>
      </div>
      <Form.Item
        name="businessRules"
        rules={[
          {
            validator: (_rule, value?: string[]) =>
              (value ?? []).join('\n').length <= MAX_RULES_TEXT_LENGTH
                ? Promise.resolve()
                : Promise.reject(new Error(t('project.about.fields.rules_too_long', { max: MAX_RULES_TEXT_LENGTH }))),
          },
        ]}
      >
        <EditableLineList
          maxLength={MAX_LINE_LENGTH}
          aria-labelledby="project-rules-label"
          itemName={t('project.about.fields.rule_noun')}
          emptyText={t('project.about.fields.rules_empty')}
          addPlaceholder={t('project.about.fields.rule_placeholder')}
          voiceSessionKey={voiceSessionKey ? `${voiceSessionKey}:rules` : undefined}
        />
      </Form.Item>

      {suggestions.length > 0 ? (
        <ul className="m-0 mb-4 list-none space-y-2 p-0">
          {suggestions.map(item => (
            <li key={`${item.blockId}:${item.rule}`}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-qa-border bg-qa-accent-soft p-2">
              <span className="min-w-0 flex-1 basis-48 break-words text-sm text-qa-text">
                {t('project.about.fields.suggested_by', { block: item.blockLabel })}: {item.rule}
              </span>
              <Button className="!h-11 sm:!h-8" icon={<PlusOutlined />} onClick={() => addRule(item.rule)}>
                {t('project.about.lines.add')}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
