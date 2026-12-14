import { appBranding } from '../../../assets/branding';

type BrandMarkProps = {
  size?: number;
  className?: string;
};

// El PNG del logo incluye el nombre; se recorta para mostrar solo el símbolo.
export function BrandMark({ size = 36, className = '' }: BrandMarkProps) {
  return (
    <span
      role="img"
      aria-label="QA Tracker"
      className={`inline-block shrink-0 ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        backgroundImage: `url(${appBranding.logoUrl})`,
        backgroundSize: '328%',
        backgroundPosition: '50% 37%',
        backgroundRepeat: 'no-repeat',
      }}
    />
  );
}
