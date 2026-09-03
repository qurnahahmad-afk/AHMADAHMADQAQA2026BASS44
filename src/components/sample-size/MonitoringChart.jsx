import React, { useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { PieChart as PieChartIcon } from "lucide-react";

export default function MonitoringChart({ transactions, sampleSizeCalcs }) {
  // Build chart data: completed vs pending by month and LOB
  const chartData = useMemo(() => {
    const byKey = {};
    transactions.forEach((t) => {
      const month = t.month || (t.transaction_date ? new Date(t.transaction_date).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "Unknown");
      const key = `${t.lob_name || "—"}|${month}`;
      if (!byKey[key]) byKey[key] = { lob: t.lob_name || "—", month, completed: 0, pending: 0 };
      if (t.evaluated) byKey[key].completed++;
      else if (t.selected_for_evaluation) byKey[key].pending++;
    });
    return Object.values(byKey).sort((a, b) => a.month.localeCompare(b.month));
  }, [transactions]);

  // Comparison: evaluated vs sample size per LOB (for monitoring type programs)
  const comparisonData = useMemo(() => {
    const byLob = {};
    sampleSizeCalcs.forEach((c) => {
      const key = c.lob_id;
      if (!byLob[key]) byLob[key] = { lob: c.lob_name, sampleSize: 0, evaluated: 0, selected: 0 };
      byLob[key].sampleSize = c.sample_size || byLob[key].sampleSize;
    });
    transactions.forEach((t) => {
      if (!t.sample_size_calc_id) return; // only count transactions linked to a sample size calc
      const key = t.lob_id;
      if (!byLob[key]) byLob[key] = { lob: t.lob_name, sampleSize: 0, evaluated: 0, selected: 0 };
      if (t.selected_for_evaluation) byLob[key].selected++;
      if (t.evaluated) byLob[key].evaluated++;
    });
    return Object.values(byLob);
  }, [transactions, sampleSizeCalcs]);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center gap-2 mb-3">
          <PieChartIcon size={18} className="text-indigo-600" />
          <h2 className="font-semibold text-slate-800">Completed vs Pending by Month & LOB</h2>
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="month" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" height={60} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="completed" name="Completed" fill="#10b981" />
            <Bar dataKey="pending" name="Pending" fill="#f59e0b" />
          </BarChart>
        </ResponsiveContainer>
        {chartData.length === 0 && <div className="text-center text-slate-400 py-4 text-sm">No randomization data yet.</div>}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <h2 className="font-semibold text-slate-800 mb-3">Sample Size vs Evaluated (Monitoring Programs)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                <th className="py-3 px-3">LOB</th>
                <th className="py-3 px-3">Sample Size (n)</th>
                <th className="py-3 px-3">Selected for Evaluation</th>
                <th className="py-3 px-3">Evaluated</th>
                <th className="py-3 px-3">Progress</th>
              </tr>
            </thead>
            <tbody>
              {comparisonData.map((c, i) => {
                const pct = c.sampleSize > 0 ? Math.round((c.evaluated / c.sampleSize) * 100) : 0;
                return (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="py-2.5 px-3 font-medium text-slate-800">{c.lob}</td>
                    <td className="py-2.5 px-3 text-indigo-700 font-bold">{c.sampleSize}</td>
                    <td className="py-2.5 px-3 text-amber-600">{c.selected}</td>
                    <td className="py-2.5 px-3 text-emerald-600">{c.evaluated}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${Math.min(pct, 100)}%` }} />
                        </div>
                        <span className="text-xs text-slate-600">{pct}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {comparisonData.length === 0 && (
                <tr><td colSpan={5} className="py-6 text-center text-slate-400">No monitoring data yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}