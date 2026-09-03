import React from "react";
import { Button } from "@/components/ui/button";
import { Download, History } from "lucide-react";

export default function HistoryTable({ records }) {
  const exportCSV = () => {
    const headers = ["Project", "LOB", "Manager Name", "Population Size (N)", "HPD %", "Precision %", "Degree of Confidence %", "Sample Size (n)", "Month", "Year", "Monitoring Type"];
    const rows = records.map((r) => [r.project_name, r.lob_name, r.manager_name, r.population_size, r.hpd, r.precision, r.degree_of_confidence, r.sample_size, r.month, r.year, r.monitoring_type]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").toString().replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "sample_size_history.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <History size={18} className="text-indigo-600" />
          <h2 className="font-semibold text-slate-800">Sample Size History</h2>
          <span className="text-sm text-slate-500">({records.length} records)</span>
        </div>
        <Button variant="outline" size="sm" onClick={exportCSV} disabled={records.length === 0}>
          <Download size={14} className="mr-1" /> Export Data
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
              <th className="py-3 px-3">Project</th>
              <th className="py-3 px-3">LOB</th>
              <th className="py-3 px-3">Manager Name</th>
              <th className="py-3 px-3">Population (N)</th>
              <th className="py-3 px-3">HPD %</th>
              <th className="py-3 px-3">Precision</th>
              <th className="py-3 px-3">Confidence</th>
              <th className="py-3 px-3">Sample Size (n)</th>
              <th className="py-3 px-3">Month/Year</th>
              <th className="py-3 px-3">Monitoring</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="py-2.5 px-3 font-medium text-slate-800">{r.project_name || "—"}</td>
                <td className="py-2.5 px-3 text-slate-600">{r.lob_name || "—"}</td>
                <td className="py-2.5 px-3 text-slate-600">{r.manager_name || "—"}</td>
                <td className="py-2.5 px-3 text-slate-600">{r.population_size || "—"}</td>
                <td className="py-2.5 px-3 text-slate-600">{r.hpd ? r.hpd + "%" : "—"}</td>
                <td className="py-2.5 px-3 text-slate-600">{r.precision}%</td>
                <td className="py-2.5 px-3 text-slate-600">{r.degree_of_confidence}%</td>
                <td className="py-2.5 px-3"><span className="font-bold text-indigo-700">{r.sample_size}</span></td>
                <td className="py-2.5 px-3 text-slate-600">{r.month} {r.year}</td>
                <td className="py-2.5 px-3"><span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{r.monitoring_type || "—"}</span></td>
              </tr>
            ))}
            {records.length === 0 && (
              <tr><td colSpan={11} className="py-8 text-center text-slate-400">No sample size calculations saved yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}