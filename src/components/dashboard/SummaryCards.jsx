import React from "react";
import { ClipboardList, TrendingUp, CheckCircle2, XCircle } from "lucide-react";

export default function SummaryCards({ total, avgScore, passed, failed, passRate, failRate }) {
  const cards = [
    { label: "Total Evaluations", value: total, icon: ClipboardList, gradient: "from-indigo-500 to-violet-500", sub: "" },
    { label: "Average Score", value: avgScore, icon: TrendingUp, gradient: "from-amber-500 to-orange-500", sub: "" },
    { label: "Pass Rate", value: `${passRate}%`, icon: CheckCircle2, gradient: "from-emerald-500 to-teal-500", sub: `${passed} passed` },
    { label: "Fail Rate", value: `${failRate}%`, icon: XCircle, gradient: "from-rose-500 to-pink-500", sub: `${failed} failed` },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div key={c.label} className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{c.label}</span>
              <span className={`p-2 rounded-xl bg-gradient-to-br ${c.gradient} text-white shadow-sm`}><Icon size={16} /></span>
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">{c.value}</div>
            {c.sub && <div className="text-xs text-slate-500 mt-0.5">{c.sub}</div>}
          </div>
        );
      })}
    </div>
  );
}