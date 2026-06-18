import { LANGUAGE_OPTIONS } from "../constants";

type LanguageSelectProps = {
  value: string;
  onChange: (value: string) => void;
  className: string;
  placeholderLabel: string;
  ariaLabel?: string;
};

export function LanguageSelect({
  value,
  onChange,
  className,
  placeholderLabel,
  ariaLabel,
}: LanguageSelectProps) {
  return (
    <select
      className={className}
      value={value}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{placeholderLabel}</option>
      {LANGUAGE_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
