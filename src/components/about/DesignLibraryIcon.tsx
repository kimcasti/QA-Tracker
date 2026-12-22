import React from 'react';
import { AppstoreOutlined } from '@ant-design/icons';
import type { DesignSystemDraftLibrary, DesignSystemLibrary } from '../../services/designSystem';
import { DESIGN_LIBRARY_ICONS } from './designLibraryIcons';

type Props = {
  library: DesignSystemDraftLibrary | DesignSystemLibrary | null | undefined;
  /** Lado en píxeles (16 por defecto). */
  size?: number;
  className?: string;
};

/**
 * Logotipo decorativo de una librería de diseño. El nombre siempre va al lado como texto, así que no tiene nombre accesible.
 * `custom` («Otra») usa un icono neutro; `none`, `null` o `undefined` no pintan nada.
 */
export function DesignLibraryIcon({ library, size = 16, className }: Props) {
  if (library === 'custom') {
    return <AppstoreOutlined aria-hidden className={`inline-flex shrink-0 text-qa-secondary ${className ?? ''}`.trim()} style={{ fontSize: size, width: size, height: size }} />;
  }
  if (library !== 'antd' && library !== 'mui' && library !== 'chakra') return null;
  const { path, color } = DESIGN_LIBRARY_ICONS[library];
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={`shrink-0 ${className ?? ''}`.trim()} style={{ flex: 'none' }} fill={color}>
    <path d={path} />
  </svg>;
}
