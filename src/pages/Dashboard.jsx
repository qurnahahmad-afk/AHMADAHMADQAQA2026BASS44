import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { Download, FileSpreadsheet } from "lucide-react";
import { resilientAll, usePolledData } from "@/lib/dataLoading";
import DashboardFilters from "@/components/dashboard/DashboardFilters";
import SummaryCards from "@/components/dashboard/SummaryCards";
import QualityMetrics from "@/components/dashboard/QualityMetrics";
import { PassFailDonut, QualityEfficiency, CoachingPanel } from "@/components/dashboard/DashboardCharts";
import { TopAgents, TopLobs } from "@/components/dashboard/TopPerformers";
import ProjectSelector from "@/components/dashboard/ProjectSelector";

const DEFAULT_FILTERS = { project_id: "", lob_id: "", task_type: "", coach: "", date_filter: "all", date_value: "" };

const avg = (arr, field) => (arr.length ? arr.reduce((s, e) => s + (e[field] || 0), 0) / arr.length : 0);

export default function Dashboard() {
  const { profile } = useProfile();
  const [evals, setEvals] = useState([]);
  const [coaching, setCoaching] = useState([]);
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  const load = async () => {
    const [e, c, p, l] = await resilientAll([
      base44.entities.Evaluation.list("-created_date", 500),
      base44.entities.Coaching.list("-created_date", 500),
      base44.entities.Project.list(),
      base44.entities.LOB.list(),
    ]);
    setEvals(e || []);
    setCoaching(c || []);
    setProjects((p || []).filter((x) => x.status !== "archived"));
    setLobs(l || []);
  };

  const { loading: pollLoading } = usePolledData(load);

  const taskTypes = useMemo(() => {
    const set = new Set();
    evals.forEach((e) => { if (e.transaction_type_name) set.add(e.transaction_type_name); });
    return [...set].sort();
  }, [evals]);

  const coaches = useMemo(() => {
    const set = new Set();
    evals.forEach((e) => { if (e.evaluator_name) set.add(e.evaluator_name); });
    coaching.forEach((c) => { if (c.assigned_coach_name) set.add(c.assigned_coach_name); });
    return [...set].sort();
  }, [evals, coaching]);

  const completed = useMemo(() => {
    return evals.filter((e) => {
      if (e.status !== "completed") return false;
      if (filters.project_id && e.project_id !== filters.project_id) return false;
      if (filters.lob_id && e.lob_id !== filters.lob_id) return false;
      if (filters.task_type && e.transaction_type_name !== filters.task_type) return false;
      if (filters.coach && e.evaluator_name !== filters.coach) return false;
      if (filters.date_filter !== "all" && filters.date_value) {
        const ref = new Date(filters.date_value);
        const evDate = e.start_time ? new Date(e.start_time) : null;
        if (!evDate) return false;
        const dayMs = 86400000;
        if (filters.date_filter === "day") return evDate.toDateString() === ref.toDateString();
        if (filters.date_filter === "week") return Math.abs(evDate - ref) < 7 * dayMs && evDate <= new Date(ref.getTime() + dayMs);
        if (filters.date_filter === "month") return evDate.getMonth() === ref.getMonth() && evDate.getFullYear() === ref.getFullYear();
        if (filters.date_filter === "quarter") { const q = Math.floor(ref.getMonth() / 3); return Math.floor(evDate.getMonth() / 3) === q && evDate.getFullYear() === ref.getFullYear(); }
        if (filters.date_filter === "year") return evDate.getFullYear() === ref.getFullYear();
      }
      return true;
    });
  }, [evals, filters]);

  const total = completed.length;
  const failed = completed.filter((e) => e.final_result === "failed").length;
  const passed = total - failed;
  const passRate = total ? Math.round((passed / total) * 1000) / 10 : 0;
  const failRate = total ? Math.round((failed / total) * 1000) / 10 : 0;
  const overall = Math.round(avg(completed, "overall_score"));
  const cca = avg(completed, "customer_critical_accuracy");
  const bca = avg(completed, "business_critical_accuracy");
  const comp = avg(completed, "compliance");
  const nca = avg(completed, "non_critical_accuracy");
  const custErrors = completed.filter((e) => e.has_customer_critical).length;
  const busErrors = completed.filter((e) => e.has_business_critical).length;
  const compErrors = completed.filter((e) => e.has_compliance_error).length;
  const softErrors = completed.reduce((s, e) => s + (e.non_critical_error_count || 0), 0);
  const activeAgents = new Set(completed.map((e) => e.agent_id).filter(Boolean)).size;

  const pendingCoaching = coaching.filter((c) => c.status === "pending").length;
  const conductedCoaching = coaching.filter((c) => c.status === "in_progress").length;
  const confirmedCoaching = coaching.filter((c) => c.status === "completed").length;
  const withinSla = coaching.filter((c) => c.sla_status === "within_sla").length;
  const outsideSla = coaching.filter((c) => c.sla_status === "outside_sla" || c.sla_status === "overdue").length;
  const slaPct = confirmedCoaching ? Math.round((withinSla / confirmedCoaching) * 1000) / 10 : 0;

  const agentRows = useMemo(() => {
    const map = {};
    completed.forEach((e) => {
      const k = e.agent_name || "Unknown";
      map[k] = map[k] || { agent: k, calls: 0, cust: [], bus: [], comp: [], soft: [], avg: [], coach: 0 };
      map[k].calls++;
      map[k].cust.push(e.customer_critical_accuracy || 0);
      map[k].bus.push(e.business_critical_accuracy || 0);
      map[k].comp.push(e.compliance || 0);
      map[k].soft.push(e.non_critical_accuracy || 0);
      map[k].avg.push(e.overall_score || 0);
    });
    coaching.forEach((c) => {
      const k = c.agent_name;
      if (map[k]) map[k].coach = (map[k].coach || 0) + 1;
    });
    return Object.values(map).map((r) => ({
      ...r,
      cust: r.cust.reduce((s, x) => s + x, 0) / r.cust.length,
      bus: r.bus.reduce((s, x) => s + x, 0) / r.bus.length,
      comp: r.comp.reduce((s, x) => s + x, 0) / r.comp.length,
      soft: r.soft.reduce((s, x) => s + x, 0) / r.soft.length,
      avg: r.avg.reduce((s, x) => s + x, 0) / r.avg.length,
    })).sort((a, b) => b.avg - a.avg).slice(0, 10);
  }, [completed, coaching]);

  const lobRows = useMemo(() => {
    const map = {};
    completed.forEach((e) => {
      const k = e.lob_name || "—";
      map[k] = map[k] || { lob: k, calls: 0, cust: [], bus: [], comp: [], soft: [], avg: [] };
      map[k].calls++;
      map[k].cust.push(e.customer_critical_accuracy || 0);
      map[k].bus.push(e.business_critical_accuracy || 0);
      map[k].comp.push(e.compliance || 0);
      map[k].soft.push(e.non_critical_accuracy || 0);
      map[k].avg.push(e.overall_score || 0);
    });
    return Object.values(map).map((r) => ({
      ...r,
      cust: r.cust.reduce((s, x) => s + x, 0) / r.cust.length,
      bus: r.bus.reduce((s, x) => s + x, 0) / r.bus.length,
      comp: r.comp.reduce((s, x) => s + x, 0) / r.comp.length,
      soft: r.soft.reduce((s, x) => s + x, 0) / r.soft.length,
      avg: r.avg.reduce((s, x) => s + x, 0) / r.avg.length,
    })).sort((a, b) => b.avg - a.avg);
  }, [completed]);

  const exportEvaluations = () => {
    const header = "Case ID,Agent,Project,LOB,Score,Result,Date\n";
    const body = completed.map((e) => [e.case_id, e.agent_name, e.project_name, e.lob_name, e.overall_score, e.final_result, (e.start_time || "").slice(0, 10)].join(",")).join("\n");
    download(new Blob([header + body], { type: "text/csv" }), "evaluations.csv");
  };
  const exportDashboard = () => {
    const rows = [
      ["Metric", "Value"],
      ["Total Evaluations", total], ["Average Score", overall], ["Pass Rate", `${passRate}%`], ["Fail Rate", `${failRate}%`],
      ["Customer Critical Accuracy", `${cca.toFixed(1)}%`], ["Business Critical Accuracy", `${bca.toFixed(1)}%`],
      ["Compliance Accuracy", `${comp.toFixed(1)}%`], ["Non-Critical Accuracy", `${nca.toFixed(1)}%`],
      ["Coaching Total", coaching.length], ["SLA %", `${slaPct}%`],
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    download(new Blob([csv], { type: "text/csv" }), "dashboard-summary.csv");
  };
  const download = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  };

  if (pollLoading && !evals.length) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" /></div>;

  const selectedProject = projects.find((p) => p.id === filters.project_id);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent">Dashboard</h1>
          <p className="text-sm text-slate-500">{selectedProject ? selectedProject.name : "All projects overview"}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportEvaluations} className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"><FileSpreadsheet size={15} /> Export Evaluations</button>
          <button onClick={exportDashboard} className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 text-white hover:from-indigo-600 hover:to-violet-600 shadow-md shadow-indigo-500/20"><Download size={15} /> Export Dashboard</button>
        </div>
      </div>

      <ProjectSelector projects={projects} selected={filters.project_id} onSelect={(id) => setFilters({ ...filters, project_id: id, lob_id: "" })} />

      <DashboardFilters filters={filters} setFilters={setFilters} projects={projects} lobs={lobs} taskTypes={taskTypes} coaches={coaches} onClear={() => setFilters(DEFAULT_FILTERS)} />

      <SummaryCards total={total} avgScore={overall} passed={passed} failed={failed} passRate={passRate} failRate={failRate} />

      <QualityMetrics cca={cca} bca={bca} comp={comp} nca={nca} custErrors={custErrors} busErrors={busErrors} compErrors={compErrors} softErrors={softErrors} evaluated={total} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <PassFailDonut passed={passed} failed={failed} />
        <QualityEfficiency avgScore={overall} evaluations={total} activeAgents={activeAgents} />
        <CoachingPanel pending={pendingCoaching} conducted={conductedCoaching} confirmed={confirmedCoaching} total={coaching.length} slaPct={slaPct} withinSla={withinSla} outsideSla={outsideSla} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <TopAgents rows={agentRows} onExport={exportEvaluations} />
        <TopLobs rows={lobRows} onExport={exportDashboard} />
      </div>
    </div>
  );
}