import React from "react";

function MetricCard({ label, value, target, errors, evaluated }) {
  const pct = Math.max(0, Math.min(100, value || 0));
  const ok = (value || 0) >= target;
  const barColor = ok ? "bg-emerald-500" : "bg-rose-500";
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900">{value?.toFixed(0) ?? 0}%</div>
      <div className="text-xs text-slate-400 mt-0.5">Target: {target}%</div>
      <div className="mt-3 h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 text-xs text-slate-500">
        <span className={ok ? "text-emerald-600 font-medium" : "text-rose-600 font-medium"}>{errors} Errors</span>
        {" / "}{evaluated} Evaluated Calls
      </div>
    </div>
  );
}

export default function QualityMetrics({ cca, bca, comp, nca, custErrors, busErrors, compErrors, softErrors, evaluated }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <MetricCard label="Customer Critical Accuracy" value={cca} target={95} errors={custErrors} evaluated={evaluated} />
      <MetricCard label="Business Critical Accuracy" value={bca} target={95} errors={busErrors} evaluated={evaluated} />
      <MetricCard label="Compliance Critical Accuracy" value={comp} target={99.5} errors={compErrors} evaluated={evaluated} />
      <MetricCard label="Soft Skills / Non-Critical Accuracy" value={nca} target={90} errors={softErrors} evaluated={evaluated} />
    </div>
  );
}