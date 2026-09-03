import React from "react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { Clock, Activity, CheckCircle2 } from "lucide-react";

export function PassFailDonut({ passed, failed }) {
  const data = [
    { name: "Pass", value: passed, fill: "#16a34a" },
    { name: "Fail", value: failed, fill: "#dc2626" },
  ];
  const total = passed + failed;
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <h3 className="font-semibold text-sm text-slate-800 mb-2">Pass / Fail Distribution</h3>
      <div className="relative" style={{ height: 180 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={55} outerRadius={80} paddingAngle={2}>
              {data.map((d, i) => <Cell key={i} fill={d.fill} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-bold text-slate-800">{total}</span>
          <span className="text-xs text-slate-400">Total</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-center">
          <div className="text-lg font-bold text-emerald-700">{passed}</div>
          <div className="text-xs text-emerald-600">Total Pass</div>
        </div>
        <div className="rounded-lg bg-rose-50 border border-rose-200 p-2 text-center">
          <div className="text-lg font-bold text-rose-700">{failed}</div>
          <div className="text-xs text-rose-600">Total Fail</div>
        </div>
      </div>
    </div>
  );
}

export function QualityEfficiency({ avgScore, evaluations, activeAgents }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <h3 className="font-semibold text-sm text-slate-800 mb-3">Quality Efficiency</h3>
      <div className="flex flex-col items-center justify-center py-2">
        <div className="text-4xl font-bold text-slate-900">{avgScore}</div>
        <div className="text-xs text-slate-500 mt-1">Average Score</div>
      </div>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <div className="rounded-lg bg-slate-100 p-2 text-center">
          <div className="text-lg font-bold text-slate-700">{evaluations}</div>
          <div className="text-xs text-slate-500">Evaluations</div>
        </div>
        <div className="rounded-lg bg-teal-50 border border-teal-200 p-2 text-center">
          <div className="text-lg font-bold text-teal-700">{activeAgents}</div>
          <div className="text-xs text-teal-600">Active Agents</div>
        </div>
      </div>
    </div>
  );
}

export function CoachingPanel({ pending, conducted, confirmed, total, slaPct, withinSla, outsideSla }) {
  const rows = [
    { label: "Pending", count: pending, icon: Clock, color: "text-amber-600" },
    { label: "Conducted", count: conducted, icon: Activity, color: "text-blue-600" },
    { label: "Confirmed", count: confirmed, icon: CheckCircle2, color: "text-teal-600" },
  ];
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <h3 className="font-semibold text-sm text-slate-800 mb-3">Coaching Sessions</h3>
      <div className="space-y-2">
        {rows.map((r) => {
          const Icon = r.icon;
          return (
            <div key={r.label} className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-slate-600"><Icon size={15} className={r.color} /> {r.label}</span>
              <span className="font-semibold text-slate-800">{r.count}</span>
            </div>
          );
        })}
        <div className="flex items-center justify-between text-sm pt-2 border-t border-slate-100">
          <span className="text-slate-700 font-medium">Total</span>
          <span className="font-bold text-slate-900">{total}</span>
        </div>
      </div>
      <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
        <div>
          <div className="text-sm font-bold text-slate-800">{slaPct}%</div>
          <div className="text-[11px] text-slate-500">SLA %</div>
        </div>
        <div>
          <div className="text-sm font-bold text-emerald-600">{withinSla}</div>
          <div className="text-[11px] text-slate-500">Within SLA</div>
        </div>
        <div>
          <div className="text-sm font-bold text-rose-600">{outsideSla}</div>
          <div className="text-[11px] text-slate-500">Outside SLA</div>
        </div>
      </div>
    </div>
  );
}