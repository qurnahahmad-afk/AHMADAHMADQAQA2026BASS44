import React from "react";
import { Target, Ruler, Search, TrendingUp, ShieldCheck } from "lucide-react";

const STAGES = [
  { key: "define", label: "Define", icon: Target, color: "text-rose-600 bg-rose-50 border-rose-200" },
  { key: "measure", label: "Measure", icon: Ruler, color: "text-amber-600 bg-amber-50 border-amber-200" },
  { key: "analyze", label: "Analyze", icon: Search, color: "text-indigo-600 bg-indigo-50 border-indigo-200" },
  { key: "improve", label: "Improve", icon: TrendingUp, color: "text-emerald-600 bg-emerald-50 border-emerald-200" },
  { key: "control", label: "Control", icon: ShieldCheck, color: "text-teal-600 bg-teal-50 border-teal-200" },
];

export default function DmaicPanel({ dmaic }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
      {STAGES.map((s) => {
        const Icon = s.icon;
        return (
          <div key={s.key} className={`rounded-xl border p-4 ${s.color}`}>
            <div className="flex items-center gap-2 mb-2">
              <Icon size={16} />
              <h4 className="font-semibold text-sm">{s.label}</h4>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{dmaic[s.key]}</p>
          </div>
        );
      })}
    </div>
  );
}