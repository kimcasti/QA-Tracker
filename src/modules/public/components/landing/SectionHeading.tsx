import type { ReactNode } from 'react';

type SectionHeadingProps = {
  id: string;
  children: ReactNode;
  className?: string;
};

export function SectionHeading({ id, children, className = 'text-qa-text' }: SectionHeadingProps) {
  return (
    <h2
      id={id}
      className={`qa-display m-0 ${className}`}
      style={{ fontSize: 'clamp(1.75rem, 1.2rem + 2.2vw, 2.75rem)' }}
    >
      {children}
    </h2>
  );
}
