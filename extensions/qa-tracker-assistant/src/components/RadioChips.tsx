import {useId} from 'react';

export type ChipOption<T extends string> = {value: T; label: string; tone: string};

type Props<T extends string> = {
  legend: string;
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** `chip` para los tipos de nota; `big` para el resultado de una prueba. */
  size?: 'chip' | 'big';
};

/** Grupo de radios nativos con aspecto de botones: las flechas y la barra espaciadora funcionan. */
export function RadioChips<T extends string>({legend, options, value, onChange, disabled, size = 'chip'}: Props<T>) {
  const name = useId();
  return (
    <fieldset className="field-group" disabled={disabled}>
      <legend>{legend}</legend>
      <div className={`radio-chips radio-chips-${size}`}>
        {options.map(option => (
          <label key={option.value} className={`radio-chip tone-${option.tone}${option.value === value ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
