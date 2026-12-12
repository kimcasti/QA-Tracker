type Props = {label: string};

/** Estado de carga con texto (no solo un icono). */
export function Spinner({label}: Props) {
  return (
    <div className="loading" role="status" aria-busy="true">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
