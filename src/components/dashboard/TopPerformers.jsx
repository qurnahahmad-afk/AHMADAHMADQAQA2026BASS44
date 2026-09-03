import React from "react";
import { Award, BarChart3, Download } from "lucide-react";

const valColor = (v) => {
  if (v == null) return "text-slate-400";
  if (v >= 90) return "text-emerald-600 font-medium";
  if (v < 0) return "text-rose-600 font-medium";
  return "text-rose-600 font-medium";
};

export function TopAgents({ rows, onExport }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-sm text-slate-800 flex items-center gap-2"><Award size={16} className="text-amber-500" /> Top Performing Agents</h3>
        <button onClick={onExport} className="text-xs text-teal-700 hover:underline flex items-center gap-1"><Download size={13} /> Export</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] text-slate-500 uppercase border-b border-slate-200">
              <th className="py-2 px-2">Agent</th>
              <th className="py-2 px-2 text-center">Calls</th>
              <th className="py-2 px-2 text-center">Cust</th>
              <th className="py-2 px-2 text-center">Bus</th>
              <th className="py-2 px-2 text-center">Comp</th>
              <th className="py-2 px-2 text-center">Soft</th>
              <th className="py-2 px-2 text-center">Avg</th>
              <th className="py-2 px-2 text-center">Coach</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.agent} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="py-2 px-2 font-medium text-slate-800 truncate max-w-[160px]">{r.agent}</td>
                <td className="py-2 px-2 text-center text-slate-600">{r.calls}</td>
                <td className={`py-2 px-2 text-center ${valColor(r.cust)}`}>{r.cust?.toFixed(0) ?? 0}%</td>
                <td className={`py-2 px-2 text-center ${valColor(r.bus)}`}>{r.bus?.toFixed(0) ?? 0}%</td>
                <td className={`py-2 px-2 text-center ${valColor(r.comp)}`}>{r.comp?.toFixed(0) ?? 0}%</td>
                <td className={`py-2 px-2 text-center ${valColor(r.soft)}`}>{r.soft?.toFixed(0) ?? 0}%</td>
                <td className="py-2 px-2 text-center font-semibold text-slate-800">{r.avg?.toFixed(0) ?? 0}</td>
                <td className="py-2 px-2 text-center text-slate-600">{r.coach}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-slate-400">No data</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function TopLobs({ rows, onExport }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-sm text-slate-800 flex items-center gap-2"><BarChart3 size={16} className="text-teal-600" /> Top Performing LOBs</h3>
        <button onClick={onExport} className="text-xs text-teal-700 hover:underline flex items-center gap-1"><Download size={13} /> Export</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] text-slate-500 uppercase border-b border-slate-200">
              <th className="py-2 px-2">LOB</th>
              <th className="py-2 px-2 text-center">Calls</th>
              <th className="py-2 px-2 text-center">Cust</th>
              <th className="py-2 px-2 text-center">Bus</th>
              <th className="py-2 px-2 text-center">Comp</th>
              <th className="py-2 px-2 text-center">Soft</th>
              <th className="py-2 px-2 text-center">Avg</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.lob} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="py-2 px-2 font-medium text-slate-800 truncate max-w-[160px]">{r.lob}</td>
                <td className="py-2 px-2 text-center text-slate-600">{r.calls}</td>
                <td className={`py-2 px-2 text-center ${valColor(r.cust)}`}>{r.cust?.toFixed(0) ?? 0}%</td>
                <td className={`py-2 px-2 text-center ${valColor(r.bus)}`}>{r.bus?.toFixed(0) ?? 0}%</td>
                <td className={`py-2 px-2 text-center ${valColor(r.comp)}`}>{r.comp?.toFixed(0) ?? 0}%</td>
                <td className={`py-2 px-2 text-center ${valColor(r.soft)}`}>{r.soft?.toFixed(0) ?? 0}%</td>
                <td className="py-2 px-2 text-center font-semibold text-slate-800">{r.avg?.toFixed(0) ?? 0}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate-400">No data</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}