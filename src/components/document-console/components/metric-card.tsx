type MetricCardProps = {
  label: string;
  value: string;
};

export function MetricCard({ label, value }: MetricCardProps) {
  return (
    <div className="border border-[#e1dccf] bg-[#fbfaf7] px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#677064]">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-[#1d2721]">{value}</p>
    </div>
  );
}
