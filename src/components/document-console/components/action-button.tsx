import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

type ActionButtonProps = {
  className: string;
  children: ReactNode;
  type?: "button" | "submit";
  loading?: boolean;
  disabled?: boolean;
  title?: string;
  icon?: ReactNode;
  spinnerClassName?: string;
  onClick?: () => void;
};

export function ActionButton({
  className,
  children,
  type = "button",
  loading = false,
  disabled = false,
  title,
  icon,
  spinnerClassName = "h-4 w-4",
  onClick,
}: ActionButtonProps) {
  return (
    <button
      type={type}
      className={className}
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      {loading ? (
        <Loader2
          aria-hidden="true"
          className={`${spinnerClassName} animate-spin`}
        />
      ) : (
        icon
      )}
      {children}
    </button>
  );
}
