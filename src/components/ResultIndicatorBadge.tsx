import React from 'react';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  PauseCircleOutlined,
} from '@ant-design/icons';
import type { TestResult } from '../types';
import { getResultIndicator, type ResultIndicatorIcon } from '../utils/resultIndicator';

const ICONS: Record<ResultIndicatorIcon, React.ReactNode> = {
  check: <CheckCircleOutlined />,
  close: <CloseCircleOutlined />,
  pause: <PauseCircleOutlined />,
  clock: <ClockCircleOutlined />,
};

interface ResultIndicatorBadgeProps {
  result: TestResult | string | null | undefined;
  readOnly?: boolean;
  onClick?: () => void;
}

/** Círculo de la columna EJECUTADO: color e icono según el resultado. */
const ResultIndicatorBadge: React.FC<ResultIndicatorBadgeProps> = ({ result, readOnly, onClick }) => {
  const indicator = getResultIndicator(result);
  return (
    <div
      role="img"
      aria-label={indicator.label}
      title={indicator.label}
      className={`w-6 h-6 rounded-full flex items-center justify-center ${
        !readOnly ? 'cursor-pointer' : 'cursor-not-allowed'
      } transition-colors ${indicator.className}`}
      onClick={!readOnly ? onClick : undefined}
    >
      {ICONS[indicator.icon]}
    </div>
  );
};

export default ResultIndicatorBadge;
