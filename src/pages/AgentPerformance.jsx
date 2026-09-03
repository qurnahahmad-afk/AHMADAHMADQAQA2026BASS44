import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Users, Award, TrendingUp, AlertTriangle } from "lucide-react";
import { resilientAll, usePolledData } from "@/lib/dataLoading";

const pctColor = (v) => {
  if (v === 0) return "text-rose-400";
  if (v >= 90) return "text-emerald-600";
  if (v >= 70) return "text-amber-600";
  return "text-rose-600";
};

export default function AgentPerformance() {
  const [evals, setEvals] = useState([]);
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);

  const [fProject, setFProject] = useState("");
  const [fLob, setFLob] = useState("");
  const [fTask, setFTask] = useState("");

  const load = async () => {
    const [e, p, l] = await resilientAll([
      base44.entities.Evaluation.filter({ status: "completed" }),
      base44.entities.Project.filter({ status: "active" }),
      base44.entities.LOB.filter({ status: "active" }),
    ]);
    setEvals(e || []); setProjects(p || []); setLobs(l || []);
  };
  usePolledData(load);

  const taskTypes = useMemo(() => [...new Set(evals.map((e) => e.transaction_type_name).filter(Boolean))], [evals]);

  const rows = useMemo(() => {
    const filtered = evals.filter((e) => {
      if (fProject && e.project_id !== fProject) return false;
      if (fLob && e.lob_id !== fLob) return false;
      if (fTask && e.transaction_type_name !== fTask) return false;
      return true;
    });
    const map = {};
    filtered.forEach((e) => {
      const key = e.agent_id || e.agent_name;
      map[key] = map[key] || { agent_name: e.agent_name, coach: e.evaluator_name, team_leader: "—", project: e.project_name, lob: e.lob_name, task: e.transaction_type_name, evals: [] };
      map[key].evals.push(e);
    });
    return Object.values(map).map((a) => {
      const n = a.evals.length;
      const avg = (field) => n ? Math.round((a.evals.reduce((s, e) => s + (e[field] || 0), 0) / n) * 10) / 10 : 0;
      const avgScore = n ? Math.round(a.evals.reduce((s, e) => s + (e.overall_score || 0), 0) / n) : 0;
      const failed = a.evals.some((e) => e.final_result === "failed");
      return {
        ...a,
        evals: n,
        cust: avg("customer_critical_accuracy"),
        bus: avg("business_critical_accuracy"),
        comp: avg("compliance"),
        non: avg("non_critical_accuracy"),
        avgScore,
        result: failed ? "Failed" : "Pass",
      };
    });
  }, [evals, fProject, fLob, fTask]);

  const totalAgents = rows.length;
  const avgScore = totalAgents ? Math.round(rows.reduce((s, r) => s + r.avgScore, 0) / totalAgents) : 0;
  const passedAgents = rows.filter((r) => r.result === "Pass").length;
  const failedAgents = totalAgents - passedAgents;
  const passRate = totalAgents ? Math.round((passedAgents / totalAgents) * 1000) / 10 : 0;

  const exportData = () => {
    const headers = ["Agent Name", "Coach", "Team Leader", "Project", "LOB", "Evals", "Task Type", "Customer Crit %", "Business Crit %", "Compliance %", "Non-Crit %", "Avg Score", "Result"];
    const data = rows.map((r) => [r.agent_name, r.coach, r.team_leader, r.project, r.lob, r.evals, r.task, `${r.cust}%`, `${r.bus}%`, `${r.comp}%`, `${r.non}%`, r.avgScore, r.result]);
    const csv = [headers, ...data].map((r) => r.map((v) => `"${String(v ?? "")}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "agent-performance.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  const summaryCards = [
    { label: "Total Agents", value: totalAgents, icon: Users, gradient: "from-indigo-500 to-violet-500" },
    { label: "Average Score", value: avgScore, icon: TrendingUp, gradient: "from-amber-500 to-orange-500" },
    { label: "Pass Rate", value: `${passRate}%`, icon: Award, gradient: "from-emerald-500 to-teal-500" },
    { label: "Failed Agents", value: failedAgents, icon: AlertTriangle, gradient: "from-rose-500 to-pink-500" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent">Agent Performance</h1>
          <p className="text-sm text-slate-500">Individual agent KPIs across evaluations</p>
        </div>
        <Button variant="outline" onClick={exportData}><Download size={16} className="mr-1" /> Export</Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summaryCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{c.label}</span>
                <span className={`p-2 rounded-xl bg-gradient-to-br ${c.gradient} text-white shadow-sm`}><Icon size={16} /></span>
              </div>
              <div className="mt-2 text-3xl font-bold text-slate-900">{c.value}</div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3 flex flex-wrap gap-2 items-end">
        <FilterSelect label="Project" value={fProject} onChange={setFProject} options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <FilterSelect label="LOB" value={fLob} onChange={setFLob} options={lobs.filter((l) => !fProject || l.project_id === fProject).map((l) => ({ value: l.id, label: l.name }))} />
        <FilterSelect label="Task Type" value={fTask} onChange={setFTask} options={taskTypes.map((t) => ({ value: t, label: t }))} />
        <Button variant="link" onClick={() => { setFProject(""); setFLob(""); setFTask(""); }} className="text-indigo-600 ml-auto">Clear Filters</Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                <th className="py-3 px-4">Agent Name</th>
                <th className="py-3 px-4">Coach</th>
                <th className="py-3 px-4">Team Leader</th>
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">LOB</th>
                <th className="py-3 px-4">Evals</th>
                <th className="py-3 px-4">Task Type</th>
                <th className="py-3 px-4 text-right">Customer Crit %</th>
                <th className="py-3 px-4 text-right">Business Crit %</th>
                <th className="py-3 px-4 text-right">Compliance %</th>
                <th className="py-3 px-4 text-right">Non-Crit %</th>
                <th className="py-3 px-4 text-right">Avg Score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-slate-100 hover:bg-indigo-50/30 transition-colors">
                  <td className="py-2.5 px-4 font-medium text-slate-800">{r.agent_name}</td>
                  <td className="py-2.5 px-4 text-slate-600">{r.coach || "—"}</td>
                  <td className="py-2.5 px-4 text-slate-600">{r.team_leader}</td>
                  <td className="py-2.5 px-4 text-slate-600">{r.project || "—"}</td>
                  <td className="py-2.5 px-4 text-slate-600">{r.lob || "—"}</td>
                  <td className="py-2.5 px-4 text-slate-600">{r.evals}</td>
                  <td className="py-2.5 px-4 text-slate-600">{r.task || "—"}</td>
                  <td className={`py-2.5 px-4 text-right ${pctColor(r.cust)}`}>{r.cust}%</td>
                  <td className={`py-2.5 px-4 text-right ${pctColor(r.bus)}`}>{r.bus}%</td>
                  <td className={`py-2.5 px-4 text-right ${pctColor(r.comp)}`}>{r.comp}%</td>
                  <td className={`py-2.5 px-4 text-right ${pctColor(r.non)}`}>{r.non}%</td>
                  <td className="py-2.5 px-4 text-right">
                    <span className="font-semibold text-slate-800">{r.avgScore}</span>{" "}
                    <span className={`text-xs px-2 py-0.5 rounded-full ${r.result === "Pass" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>{r.result}</span>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={12} className="py-8 text-center text-slate-400">No agent performance data.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }) {
  return (
    <div>
      <Label className="text-xs text-slate-500">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-9 w-40"><SelectValue placeholder={`All ${label}`} /></SelectTrigger>
        <SelectContent>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}