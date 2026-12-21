import React, { useMemo } from 'react';
import { Avatar, Select, Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import type { DefaultOptionType, SelectProps } from 'antd/es/select';
import { UserOutlined } from '@ant-design/icons';
import type { ParticipantDirectoryMember } from '../types/model';

import {
  buildParticipantOptions,
  canonicalizeParticipantValues,
  normalizeParticipantKey,
  type ParticipantOption,
  type ParticipantValueField,
} from '../utils/participantOptions';

type ValueField = ParticipantValueField;

type ParticipantDirectoryOption = DefaultOptionType & ParticipantOption;

export interface ParticipantSelectProps
  extends Omit<SelectProps<any, ParticipantDirectoryOption>, 'mode' | 'options' | 'tagRender'> {
  members: ParticipantDirectoryMember[];
  valueField?: ValueField;
  multiple?: boolean;
  allowCustomOptions?: boolean;
  extraOptions?: Array<{
    label: string;
    value: string;
  }>;
  /** Texto opcional bajo cada opción de la lista (p. ej. "No disponible 10:30–11:30"). */
  getOptionNote?: (option: ParticipantOption) => string | undefined;
}

type ParticipantTagProps = Parameters<
  NonNullable<SelectProps<string[], ParticipantDirectoryOption>['tagRender']>
>[0];

function getInitials(name: string) {
  return name
    .split(' ')
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function ParticipantSelect({
  members,
  valueField = 'id',
  multiple = true,
  allowCustomOptions = false,
  extraOptions = [],
  getOptionNote,
  ...props
}: ParticipantSelectProps) {
  const { t } = useTranslation();
  const options = useMemo<ParticipantDirectoryOption[]>(
    () => buildParticipantOptions(members, valueField, extraOptions),
    [extraOptions, members, valueField],
  );

  const { onChange: onChangeProp, ...restProps } = props;

  const handleChange: SelectProps<any, ParticipantDirectoryOption>['onChange'] = (value, option) => {
    if (multiple && allowCustomOptions && Array.isArray(value)) {
      // Miembros/externos del directorio primero; las manuales después.
      const prioritized = [
        ...options.filter(item => !item.isManual),
        ...options.filter(item => item.isManual),
      ];
      onChangeProp?.(canonicalizeParticipantValues(value as string[], prioritized), option);
      return;
    }
    onChangeProp?.(value, option);
  };

  const optionsByValue = useMemo(
    () => new Map(options.map(option => [normalizeParticipantKey(option.value), option])),
    [options],
  );

  const renderAvatar = (option?: ParticipantDirectoryOption) => {
    const member = option?.member;
    const label = option?.label || option?.value || '';

    return (
      <Avatar
        size={28}
        src={member?.avatarUrl}
        icon={!member?.avatarUrl ? <UserOutlined /> : undefined}
        style={!member?.avatarUrl ? { backgroundColor: '#e2e8f0', color: '#475569' } : undefined}
      >
        {!member?.avatarUrl ? getInitials(label) : null}
      </Avatar>
    );
  };

  const renderTag = ({ label, value, closable, onClose, isMaxTag }: ParticipantTagProps) => {
    // Chip de desbordamiento ("+ N ..."): no es un participante, solo texto neutro.
    if (isMaxTag) {
      return (
        <Tag className="mr-1 inline-flex items-center gap-2 rounded-full px-2 py-1" style={{ marginInlineEnd: 6 }}>
          <span>{label}</span>
        </Tag>
      );
    }

    const option = optionsByValue.get(normalizeParticipantKey(value));
    const isExternalOption = option?.member?.isExternal || option?.isManual || !option?.member;
    const sourceLabel = isExternalOption ? t('project.participants.external') : t('project.participants.member');
    const sourceColor = isExternalOption ? 'gold' : 'blue';

    return (
      <Tag
        closable={closable}
        onClose={onClose}
        className="mr-1 inline-flex items-center gap-2 rounded-full px-2 py-1"
        style={{ marginInlineEnd: 6 }}
      >
        {renderAvatar(option)}
        <span>{label}</span>
        {option?.member || (allowCustomOptions && option?.isManual) || (allowCustomOptions && !option) ? (
          <Tag color={sourceColor} className="!m-0 rounded-full border-0 text-[10px] font-bold">
            {sourceLabel}
          </Tag>
        ) : null}
      </Tag>
    );
  };

  return (
    <Select<any, ParticipantDirectoryOption>
      mode={multiple ? (allowCustomOptions ? 'tags' : 'multiple') : undefined}
      options={options}
      optionFilterProp="label"
      maxTagCount="responsive"
      allowClear
      showSearch
      tokenSeparators={allowCustomOptions ? [','] : undefined}
      notFoundContent={
        allowCustomOptions
          ? t('project.participants.add_external_hint')
          : undefined
      }
      filterOption={(input, option) =>
        (option?.searchText || option?.label || '').toLowerCase().includes(input.toLowerCase())
      }
      optionRender={option => {
        const typedOption = option.data as ParticipantDirectoryOption;
        const isExternalOption =
          typedOption.member?.isExternal || typedOption.isManual || !typedOption.member;
        const sourceLabel = isExternalOption ? t('project.participants.external') : t('project.participants.member');
        const sourceColor = isExternalOption ? 'gold' : 'blue';
        const note = getOptionNote?.(typedOption);

        return (
          <div className="flex items-center gap-3 py-1">
            {renderAvatar(typedOption)}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <div className="truncate font-medium text-slate-800">{typedOption.label}</div>
                {typedOption.member || typedOption.isManual ? (
                  <Tag color={sourceColor} className="!m-0 rounded-full border-0 text-[10px] font-bold">
                    {sourceLabel}
                  </Tag>
                ) : null}
              </div>
              <div className="truncate text-xs text-slate-500">
                {typedOption.member?.isExternal
                  ? typedOption.member?.title || t('project.participants.external_participant')
                  : typedOption.member?.username
                    ? `@${typedOption.member.username}`
                    : typedOption.member?.title || ''}
              </div>
              {note && <div className="break-words text-xs font-semibold text-qa-text">{note}</div>}
            </div>
          </div>
        );
      }}
      tagRender={multiple ? renderTag : undefined}
      {...restProps}
      onChange={handleChange}
    />
  );
}

export default ParticipantSelect;
