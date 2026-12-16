import type { ReactNode } from 'react';
import { Empty } from 'antd';
import { BugitoFigure } from './BugitoFigure';
import type { BugitoPose } from './poses';

interface BugitoEmptyProps {
  pose: BugitoPose;
  description: ReactNode;
  size?: number;
  className?: string;
  children?: ReactNode;
}

export function BugitoEmpty({ pose, description, size = 120, className, children }: BugitoEmptyProps) {
  return (
    <Empty
      className={className}
      description={description}
      image={<BugitoFigure pose={pose} size={size} />}
      styles={{ image: { height: 'auto' } }}
    >
      {children}
    </Empty>
  );
}
