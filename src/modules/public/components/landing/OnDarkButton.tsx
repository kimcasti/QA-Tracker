import type { ReactNode } from 'react';
import { Button } from 'antd';

type OnDarkButtonProps = {
  children: ReactNode;
  onClick: () => void;
  className?: string;
};

/** Botón blanco con texto marino, para fondos `qa-primary` / `qa-primary-deep`. */
export function OnDarkButton({ children, onClick, className = '' }: OnDarkButtonProps) {
  return (
    <Button
      size="large"
      onClick={onClick}
      className={`!border-white !bg-white !px-6 !text-qa-primary hover:!border-qa-accent-soft hover:!bg-qa-accent-soft hover:!text-qa-primary focus-visible:!outline-white ${className}`}
    >
      {children}
    </Button>
  );
}
