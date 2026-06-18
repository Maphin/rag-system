import { AlertCircle } from "lucide-react";

type StatusMessageBannerProps = {
  message: string | null;
};

export function StatusMessageBanner({ message }: StatusMessageBannerProps) {
  if (!message) {
    return null;
  }

  return (
    <div className="flex items-start gap-3 border border-[#d4a373] bg-[#fff7ed] px-4 py-3 text-sm text-[#6b3d13]">
      <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4" />
      <span>{message}</span>
    </div>
  );
}
