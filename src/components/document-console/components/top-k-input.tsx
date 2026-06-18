import { TOP_K_MAX, TOP_K_MIN } from "../constants";
import { parseTopK } from "../utils";

type TopKInputProps = {
  value: number;
  onChange: (value: number) => void;
  className: string;
  ariaLabel: string;
};

export function TopKInput({
  value,
  onChange,
  className,
  ariaLabel,
}: TopKInputProps) {
  return (
    <input
      className={className}
      type="number"
      min={TOP_K_MIN}
      max={TOP_K_MAX}
      value={value}
      aria-label={ariaLabel}
      onChange={(event) => onChange(parseTopK(event.target.value))}
    />
  );
}
