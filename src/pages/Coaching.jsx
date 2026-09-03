import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useGlossary } from "@/lib/GlossaryContext";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, logAudit, notifyUser } from "@/lib/qms";
import { resilientAll, usePolledData } from "@/lib/dataLoading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, FileText, FileSpreadsheet, File as FilePdf, TrendingUp, Pencil, Download, ShieldCheck, AlertCircle, CheckCircle2, Clock, Gauge, XCircle, Play, Calendar, Save, Sparkles, AlertTriangle, X } from "lucide-react";
import CreateCoachingModal from "@/components/coaching/CreateCoachingModal";
import ViewEvalModal from "@/components/coaching/ViewEvalModal";

const AVATAR_COLORS = ["bg-rose-500", "bg-orange-500", "bg-amber-500", "bg-emerald-500", "bg-teal-500", "bg-sky-500", "bg-indigo-500", "bg-violet-500"];
const colorFor = (name) => { const n = (name || "?").toUpperCase().charCodeAt(0) || 0; return AVATAR_COLORS[n % AVATAR_COLORS.length]; };
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }) : "—");

export default function Coaching() {
  const { term } = useGlossary();
  const { profile } = useProfile();
  const [records, setRecords] = useState([]);
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [agents, setAgents] = useState([]);
  const [evals, setEvals] = useState([]);
  const [tab, setTab] = useState("all");
  const [conduct, setConduct] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [viewEval, setViewEval] = useState(null);

  const [fProject, setFProject] = useState("");
  const [fLob, setFLob] = useState("");
  const [fTask, setFTask] = useState("");
  const [fCoach, setFCoach] = useState("");
  const [fDate, setFDate] = useState("");
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");
  const [statFrom, setStatFrom] = useState("");
  const [statTo, setStatTo] = useState("");
  const [dismissedAlerts, setDismissedAlerts] = useState(() => {
    try { return JSON.parse(localStorage.getItem("dismissedCoachingAlerts") || "[]"); } catch { return []; }
  });

 // All pending coaching sessions (auto-created from failed evals + manually created pending)
  const allPending = useMemo(() => {
    return records.filter((c) => c.status === "pending" || c.status === "in_progress");
  }, [records]);

  const newAlerts = useMemo(() => {
    return allPending.filter((c) => !dismissedAlerts.includes(c.id));
  }, [allPending, dismissedAlerts]);

  const dismissAlert = (id) => {
    const updated = [...dismissedAlerts, id];
    setDismissedAlerts(updated);
    localStorage.setItem("dismissedCoachingAlerts", JSON.stringify(updated));
  };

  const load = async () => {
    const [rows, p, a, ev, allLobs] = await resilientAll([
      base44.entities.Coaching.list("-created_date", 500),
      base44.entities.Project.filter({ status: "active" }),
      base44.entities.UserProfile.filter({ status: "active" }),
      base44.entities.Evaluation.list("-created_date", 500),
      base44.entities.LOB.filter({ status: "active" }),
    ]);
    setRecords(rows || []);
    setProjects(p || []);
    setAgents((a || []).filter((x) => x.role === "Agent"));
    setEvals(ev || []);
    setLobs(allLobs || []);
  };

  const evalMap = useMemo(() => {
    const m = {};
    (evals || []).forEach((e) => { m[e.id] = e; });
    return m;
  }, [evals]);
  const { loading } = usePolledData(load);

  const computeSla = (c) => {
    if (c.status === "completed") return c.sla_status;
    if (c.status === "cancelled") return "n/a";
    const due = new Date(c.due_date);
    const overdue = due < new Date();
    return overdue ? "overdue" : "within_sla";
  };

  const enriched = useMemo(() => records.map((c) => ({ ...c, sla_status: computeSla(c) })), [records]);

  // Statistics filtered by date range (if set)
  const statFiltered = useMemo(() => {
    return enriched.filter((c) => {
      const d = c.start_time || c.completion_date || c.created_date;
      if (!d) return false;
      const dateStr = new Date(d).toISOString().slice(0, 10);
      if (statFrom && dateStr < statFrom) return false;
      if (statTo && dateStr > statTo) return false;
      return true;
    });
  }, [enriched, statFrom, statTo]);

  const pending = statFiltered.filter((c) => c.status === "pending" || c.status === "in_progress");
  const completed = statFiltered.filter((c) => c.status === "completed");
  const confirmed = completed.filter((c) => c.action_plan);

  const total = statFiltered.length;
  const completedCount = completed.length;
  const withinSla = completed.filter((c) => c.sla_status === "within_sla").length;
  const outsideSla = completed.filter((c) => c.sla_status === "outside_sla" || c.sla_status === "overdue").length;
  const overdue = statFiltered.filter((c) => c.sla_status === "overdue").length;
  const slaPct = completedCount ? Math.round((withinSla / completedCount) * 1000) / 10 : 0;
  const passed = completed.filter((c) => (c.details || "").includes("Pass/Fail: Pass")).length;
  const failed = completed.filter((c) => (c.details || "").includes("Pass/Fail: Failed")).length;

  const strengthPoints = completed.filter((c) => c.strengths).length;
  const improvementPoints = completed.filter((c) => c.weaknesses).length;
  const actionPoints = completed.filter((c) => c.action_plan).length;

  const filteredRecords = enriched.filter((c) => {
    if (fProject && c.project_id !== fProject) return false;
    if (fLob && c.lob_id !== fLob) return false;
    if (fTask && c.transaction_type_name !== fTask) return false;
    if (fCoach && c.assigned_coach_id !== fCoach) return false;
    if (fDate) {
      const d = c.start_time ? new Date(c.start_time).toISOString().slice(0, 10) : "";
      if (d !== fDate) return false;
    }
    return true;
  });

  const tabSet = tab === "pending" ? pending : tab === "conducted" ? completed : tab === "confirmed" ? confirmed : filteredRecords;

  const clearFilters = () => { setFProject(""); setFLob(""); setFTask(""); setFCoach(""); setFDate(""); };

  const submitCoaching = async (rec, data) => {
    const end_time = new Date().toISOString();
    const duration_minutes = data.duration_minutes != null ? data.duration_minutes : Math.round((new Date(end_time) - new Date(rec.created_date)) / 60000);
    const withinSla = new Date(end_time) <= new Date(rec.due_date);
    const updates = { ...data, status: "completed", end_time, duration_minutes, completion_date: end_time, sla_status: withinSla ? "within_sla" : "outside_sla" };
    await base44.entities.Coaching.update(rec.id, updates);
    await logAudit({ action: "Coaching completed", module: "Coaching", record_id: rec.id, new_value: updates });
    if (rec.agent_id) {
      await notifyUser(rec.agent_id, "Coaching Completed", `Coaching for case ${rec.case_id} has been completed by ${profile.full_name}.`, "coaching", rec.id, "Coaching");
    }
    setConduct(null);
    load();
  };

  const exportData = (type) => {
    const headers = ["Agent", "Project", "LOB", "Status", "Due Date", "SLA", "Strengths", "Improvement", "Action Plan"];
    const rows = filteredRecords.map((c) => [c.agent_name, c.project_name, c.lob_name, c.status, c.due_date, c.sla_status, c.strengths, c.weaknesses, c.action_plan]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").toString().replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `coaching.${type === "excel" ? "csv" : type}`; a.click();
    URL.revokeObjectURL(url);
  };

  // Export ALL coaching data within a date range (regardless of filters)
  const exportAllByDate = (type) => {
    const filtered = enriched.filter((c) => {
      const d = c.start_time || c.completion_date || c.created_date;
      if (!d) return false;
      const dateStr = new Date(d).toISOString().slice(0, 10);
      if (exportFrom && dateStr < exportFrom) return false;
      if (exportTo && dateStr > exportTo) return false;
      return true;
    });
    const headers = ["Agent", "Employee Code", "Project", "LOB", "Transaction Type", "Case ID", "Status", "Coach", "Team Leader", "Quality Coach", "Due Date", "Start Time", "End Time", "Duration (min)", "SLA Status", "Strengths", "Improvement", "Action Plan", "Details", "Completion Date"];
    const rows = filtered.map((c) => [c.agent_name, c.employee_code || "", c.project_name, c.lob_name, c.transaction_type_name, c.case_id, c.status, c.assigned_coach_name, c.team_leader_name, c.quality_coach_name, c.due_date, c.start_time, c.end_time, c.duration_minutes, c.sla_status, c.strengths, c.weaknesses, c.action_plan, c.details, c.completion_date]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").toString().replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `coaching_all_${exportFrom || "all"}_to_${exportTo || "now"}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  // Export statistics summary by date range
  const exportStats = () => {
    const headers = ["Metric", "Value"];
    const rows = [
      ["Date Range", `${statFrom || "All"} to ${statTo || "All"}`],
      ["Total Coaching Sessions", total],
      ["Total Pending Coaching", pending.length],
      ["Total Completed Coaching", completedCount],
      ["SLA %", `${slaPct}%`],
      ["Coaching Within SLA", withinSla],
      ["Coaching Outside SLA", outsideSla],
      ["Overdue", overdue],
      ["Total Passed Evaluations", passed],
      ["Total Failed Evaluations", failed],
      ["Strength Points", strengthPoints],
      ["Improvement Points", improvementPoints],
      ["Action Points", actionPoints],
    ];
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").toString().replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `coaching_stats_${statFrom || "all"}_to_${statTo || "now"}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  // Fetch an evaluation by ID if not already in evalMap
  const fetchEval = async (id) => {
    if (evalMap[id]) return evalMap[id];
    try {
      const ev = await base44.entities.Evaluation.get(id);
      if (ev) {
        setEvals((prev) => [...prev, ev]);
        return ev;
      }
    } catch (e) { /* ignore */ }
    return null;
  };

  const handleViewEval = async (c) => {
    if (c.evaluation_id) {
      const ev = await fetchEval(c.evaluation_id);
      setViewEval(ev);
    }
  };

  const exportRecord = (c) => {
    const headers = ["Field", "Value"];
    const ev = c.evaluation_id ? evalMap[c.evaluation_id] : null;
    const rows = [
      ["Agent", c.agent_name],
      ["Project", c.project_name],
      ["LOB", c.lob_name],
      ["Transaction Type", c.transaction_type_name],
      ["Case ID", c.case_id],
      ["Status", c.status],
      ["Due Date", c.due_date],
      ["SLA Status", c.sla_status],
      ["Assigned Coach", c.assigned_coach_name],
      ["Team Leader", c.team_leader_name],
      ["Quality Coach", c.quality_coach_name],
      ["Eval Score", ev?.overall_score != null ? `${ev.overall_score}%` : "—"],
      ["Eval Result", ev?.final_result || "—"],
      ["Strengths", c.strengths],
      ["Improvement", c.weaknesses],
      ["Action Plan", c.action_plan],
      ["Details", c.details],
    ];
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").toString().replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `coaching_${c.case_id || c.id}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {newAlerts.length > 0 && (
        <div className="fixed top-4 right-4 z-50 max-w-md bg-rose-50 border-2 border-rose-500 rounded-xl shadow-lg p-4 animate-flash">
          <div className="flex items-start gap-3">
            <AlertTriangle className="text-rose-600 mt-0.5 shrink-0 animate-bounce" size={24} />
            <div className="flex-1">
              <h3 className="font-bold text-rose-700">Coaching Required — Pending Sessions</h3>
              <p className="text-sm text-rose-600 mt-1">
                {newAlerts.length} coaching session{newAlerts.length > 1 ? "s" : ""} pending and awaiting action.
              </p>
              <ul className="text-sm text-rose-600 mt-2 space-y-1 max-h-32 overflow-y-auto">
                {newAlerts.slice(0, 5).map((c) => {
                  const ev = c.evaluation_id ? evalMap[c.evaluation_id] : null;
                  const score = ev?.overall_score != null ? `${ev.overall_score}%` : "—";
                  return (
                    <li key={c.id} className="flex items-start justify-between gap-2">
                      <span>
                        <strong>{c.agent_name}</strong> · Case {c.case_id} · Score: <strong className="text-rose-700">{score}</strong>
                        {c.team_leader_name ? ` · TL: ${c.team_leader_name}` : ""}
                        {c.assigned_coach_name ? ` · Coach: ${c.assigned_coach_name}` : ""}
                      </span>
                      <button onClick={() => dismissAlert(c.id)} className="text-rose-400 hover:text-rose-600 shrink-0">
                        <X size={14} />
                      </button>
                    </li>
                  );
                })}
                {newAlerts.length > 5 && <li className="text-xs text-rose-500 italic">...and {newAlerts.length - 5} more</li>}
              </ul>
            </div>
            <button onClick={() => { newAlerts.forEach((a) => dismissAlert(a.id)); }} className="text-rose-400 hover:text-rose-600 shrink-0" title="Dismiss all">
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{term("COACHING")}</h1>
          <p className="text-sm text-slate-500">Pending ({pending.length}) · {total} sessions</p>
        </div>
        <div className="flex gap-2 flex-wrap items-end">
          {hasPermission(profile, "Create Coaching") && (
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => setCreateOpen(true)}><Plus size={16} className="mr-1" /> Create Coaching</Button>
          )}
          <Button variant="outline" onClick={() => exportData("csv")}><FileText size={16} className="mr-1" /> CSV</Button>
          <Button variant="outline" onClick={() => exportData("excel")}><FileSpreadsheet size={16} className="mr-1" /> Excel</Button>
          <Button variant="outline" onClick={() => window.print()}><FilePdf size={16} className="mr-1" /> PDF</Button>
          <div className="flex items-center gap-1 border-l border-slate-200 pl-2 ml-1">
            <div>
              <Label className="text-[10px] text-slate-500">Export From</Label>
              <Input type="date" value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} className="h-8 w-36 text-xs" />
            </div>
            <div>
              <Label className="text-[10px] text-slate-500">Export To</Label>
              <Input type="date" value={exportTo} onChange={(e) => setExportTo(e.target.value)} className="h-8 w-36 text-xs" />
            </div>
            <Button variant="outline" onClick={() => exportAllByDate("csv")} disabled={!exportFrom && !exportTo}><Download size={14} className="mr-1" /> Export All by Date</Button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 flex flex-wrap gap-2 items-end">
        <TrendingUp size={16} className="text-indigo-600 mt-2" />
        <span className="text-sm font-medium text-slate-700 mt-2">Statistics Date Range:</span>
        <div>
          <Label className="text-[10px] text-slate-500">From</Label>
          <Input type="date" value={statFrom} onChange={(e) => setStatFrom(e.target.value)} className="h-8 w-36 text-xs" />
        </div>
        <div>
          <Label className="text-[10px] text-slate-500">To</Label>
          <Input type="date" value={statTo} onChange={(e) => setStatTo(e.target.value)} className="h-8 w-36 text-xs" />
        </div>
        <Button variant="outline" size="sm" onClick={exportStats}><Download size={14} className="mr-1" /> Export Stats</Button>
        {(statFrom || statTo) && <Button variant="link" size="sm" onClick={() => { setStatFrom(""); setStatTo(""); }} className="text-emerald-600">Clear</Button>}
        <span className="text-xs text-slate-400 mt-2">{statFrom || statTo ? `Showing: ${statFrom || "start"} to ${statTo || "now"}` : "Showing all dates"}</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={<FileText size={18} />} label="Total Coaching Sessions" value={total} />
        <StatCard icon={<Clock size={18} />} label="Total Pending Coaching" value={pending.length} accent="amber" />
        <StatCard icon={<CheckCircle2 size={18} />} label="Total Completed Coaching" value={completedCount} accent="emerald" />
        <StatCard icon={<Gauge size={18} />} label="SLA %" value={`${slaPct}%`} accent="emerald" />
        <StatCard icon={<CheckCircle2 size={18} />} label="Total Passed Evaluations" value={passed} accent="emerald" />
        <StatCard icon={<XCircle size={18} />} label="Total Failed Evaluations" value={failed} accent="rose" />
        <StatCard icon={<ShieldCheck size={18} />} label="Coaching Within SLA" value={withinSla} accent="emerald" />
        <StatCard icon={<AlertCircle size={18} />} label="Coaching Outside SLA" value={outsideSla} accent="rose" />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center gap-2 mb-3">
          <TrendingUp size={18} className="text-emerald-600" />
          <h2 className="font-semibold text-slate-800">Coaching Count by Category</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <CategoryCard label="Strength Points" value={strengthPoints} bg="bg-emerald-50" text="text-emerald-700" />
          <CategoryCard label="Improvement Points" value={improvementPoints} bg="bg-orange-50" text="text-orange-700" />
          <CategoryCard label="Action Points" value={actionPoints} bg="bg-sky-50" text="text-sky-700" />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 flex flex-wrap gap-2 items-end">
        <FilterSelect label="Project" value={fProject} onChange={setFProject} options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <FilterSelect label="LOB" value={fLob} onChange={setFLob} options={lobs.filter((l) => !fProject || l.project_id === fProject).map((l) => ({ value: l.id, label: l.name }))} />
        <FilterSelect label="Task Type" value={fTask} onChange={setFTask} options={[...new Set(enriched.map((c) => c.transaction_type_name).filter(Boolean))].map((t) => ({ value: t, label: t }))} />
        <FilterSelect label="Coach" value={fCoach} onChange={setFCoach} options={[...new Set(enriched.map((c) => c.assigned_coach_id).filter(Boolean))].map((id) => { const c = enriched.find((x) => x.assigned_coach_id === id); return { value: id, label: c.assigned_coach_name || id }; })} />
        <div>
          <Label className="text-xs text-slate-500">Date Value</Label>
          <Input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} className="h-9 w-40" />
        </div>
        <Button variant="link" onClick={clearFilters} className="text-emerald-600">Clear Filters</Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="conducted">Conducted</TabsTrigger>
          <TabsTrigger value="confirmed">Confirmed</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {tabSet.map((c) => (
              <CoachingCard
                key={c.id}
                c={c}
                profile={profile}
                evalMap={evalMap}
                onConduct={() => setConduct(c)}
                onViewEval={() => handleViewEval(c)}
                onExport={() => exportRecord(c)}
              />
            ))}
          </div>
          {tabSet.length === 0 && <div className="text-center text-slate-400 py-12">No coaching records.</div>}
        </TabsContent>
      </Tabs>

      {conduct && <ConductModal record={conduct} evalMap={evalMap} profile={profile} onClose={() => setConduct(null)} onSubmit={submitCoaching} />}
      {viewEval && <ViewEvalModal evaluation={viewEval} onClose={() => setViewEval(null)} />}
      {createOpen && (
        <CreateCoachingModal
          projects={projects}
          agents={agents}
          lobs={lobs}
          profile={profile}
          onClose={() => setCreateOpen(false)}
          onCreated={load}
        />
      )}
    </div>
  );
}

function StatCard({ icon, label, value, accent }) {
  const color = accent === "rose" ? "text-rose-600" : accent === "amber" ? "text-amber-600" : accent === "emerald" ? "text-emerald-600" : "text-slate-900";
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="text-xs text-slate-500 uppercase">{label}</div>
        <span className="text-slate-400">{icon}</span>
      </div>
      <div className={`text-2xl font-semibold mt-1 ${color}`}>{value}</div>
    </div>
  );
}

function CategoryCard({ label, value, bg, text }) {
  return (
    <div className={`rounded-lg p-4 ${bg}`}>
      <div className={`text-2xl font-semibold ${text}`}>{value}</div>
      <div className={`text-sm ${text}`}>{label}</div>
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

function CoachingCard({ c, profile, evalMap, onConduct, onViewEval, onExport }) {
  const isPending = c.status === "pending" || c.status === "in_progress";
  const isCompleted = c.status === "completed";
  const ev = c.evaluation_id ? evalMap[c.evaluation_id] : null;
  const evalLabel = ev ? `Eval: ${ev.overall_score ?? "—"} (${ev.final_result === "passed" ? "Pass" : ev.final_result === "failed" ? "Failed" : "—"})` : c.evaluation_id ? "Eval: (loading)" : "Eval: —";
  const dur = c.duration_minutes ? `${String(Math.floor(c.duration_minutes / 60)).padStart(2, "0")}:${String(c.duration_minutes % 60).padStart(2, "0")}` : "—";
  const hasEval = !!c.evaluation_id;
  return (
    <div className={`rounded-xl border shadow-sm p-4 space-y-3 ${isPending ? "bg-rose-50 border-rose-400 border-2 animate-flash" : isCompleted ? "bg-emerald-50 border-emerald-300" : "bg-white border-slate-200"}`}>
      <div className="flex items-center gap-2">
        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold border ${isPending ? "bg-rose-100 text-rose-700 border-rose-200" : isCompleted ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-teal-50 text-teal-700 border-teal-100"}`}>
          <Calendar size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-slate-800 truncate">{c.agent_name}</div>
          <div className="text-xs text-slate-500 truncate">{c.project_name} · {c.lob_name || c.transaction_type_name || "—"}</div>
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${isCompleted ? "bg-emerald-100 text-emerald-800" : c.status === "overdue" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{c.status?.replace("_", " ")}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1"><Calendar size={12} className="text-slate-400" /> Scheduled: {fmtDate(c.due_date)}</span>
        <span className="text-slate-700">{evalLabel}</span>
        <span className="inline-flex items-center gap-1"><Clock size={12} className="text-slate-400" /> Duration: {dur}</span>
      </div>
      <div className="space-y-1.5">
        {c.strengths ? (
          <div className="rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800"><span className="font-semibold">Strengths:</span> {c.strengths}</div>
        ) : null}
        {c.weaknesses ? (
          <div className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800"><span className="font-semibold">Improvement:</span> {c.weaknesses}</div>
        ) : null}
        {c.action_plan ? (
          <div className="rounded-md bg-sky-50 px-2.5 py-1.5 text-xs text-sky-800"><span className="font-semibold">Actions:</span> {c.action_plan}</div>
        ) : null}
        {!c.strengths && !c.weaknesses && !c.action_plan && <div className="text-xs text-slate-400 italic">No coaching details yet.</div>}
      </div>
      <div className="text-xs text-slate-400 leading-relaxed">
        Case {c.case_id || "—"}{c.transaction_type_name ? ` · ${c.transaction_type_name}` : ""}{c.assigned_coach_name ? ` · Coach: ${c.assigned_coach_name}` : ""}
      </div>
      <div className="flex items-center gap-1 pt-1 border-t border-slate-100">
        <Button variant="link" size="sm" className="text-slate-700 px-0 hover:text-teal-700" disabled={!hasEval} onClick={onViewEval}>View Eval &gt;</Button>
        <div className="flex-1" />
        {hasPermission(profile, "Conduct Coaching") && isPending && <Button variant="ghost" size="sm" onClick={onConduct}><Play size={14} className="mr-1" /> Conduct</Button>}
        {hasPermission(profile, "Edit Coaching") && <Button variant="ghost" size="sm" onClick={onConduct}><Pencil size={14} className="mr-1" /> Edit</Button>}
        <Button variant="ghost" size="sm" onClick={onExport} title="Export"><Download size={14} /></Button>
      </div>
    </div>
  );
}

function ConductModal({ record, evalMap, profile, onClose, onSubmit }) {
  const ev = record.evaluation_id ? evalMap[record.evaluation_id] : null;
  const [strengths, setStr] = useState(record.strengths || "");
  const [weaknesses, setWeak] = useState(record.weaknesses || "");
  const [feedback, setFeedback] = useState(record.details || "");
  const [action_plan, setPlan] = useState(record.action_plan || "");
  const [notes, setNotes] = useState("");
  const [hh, setHh] = useState("0");
  const [mm, setMm] = useState("10");
  const [saving, setSaving] = useState(false);

  const evalDate = ev?.start_time ? new Date(ev.start_time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
  const passFail = ev ? (ev.final_result === "passed" ? "Pass" : ev.final_result === "failed" ? "Failed" : "—") : "—";
  const txn = record.transaction_type_name || ev?.transaction_type_name || "—";

  const save = () => {
    setSaving(true);
    const duration_minutes = Number(hh) * 60 + Number(mm);
    const details = [feedback, notes ? `Notes: ${notes}` : ""].filter(Boolean).join("\n");
    onSubmit(record, { strengths, weaknesses, action_plan, details, duration_minutes })
      .finally(() => setSaving(false));
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Coaching Form — {record.agent_name}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="bg-slate-50 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
            <div><span className="text-slate-500 text-xs block">Agent</span><span className="text-slate-800 font-medium">{record.agent_name}</span></div>
            <div><span className="text-slate-500 text-xs block">Coach</span><span className="text-slate-800 font-medium">{record.assigned_coach_name || profile?.full_name || "—"}</span></div>
            <div><span className="text-slate-500 text-xs block">Team Leader</span><span className="text-slate-800 font-medium">{record.team_leader_name || "—"}</span></div>
            <div><span className="text-slate-500 text-xs block">Eval Date</span><span className="text-slate-800 font-medium">{evalDate}</span></div>
            <div><span className="text-slate-500 text-xs block">Transaction</span><span className="text-slate-800 font-medium">{txn}</span></div>
            <div><span className="text-slate-500 text-xs block">Pass/Fail</span><span className={`font-medium ${passFail === "Failed" ? "text-rose-600" : passFail === "Pass" ? "text-emerald-600" : "text-slate-800"}`}>{passFail}</span></div>
            <div><span className="text-slate-500 text-xs block">Score</span><span className={`font-bold ${passFail === "Failed" ? "text-rose-600" : passFail === "Pass" ? "text-emerald-600" : "text-slate-800"}`}>{ev?.overall_score != null ? `${ev.overall_score}%` : "—"}</span></div>
          </div>

          <div>
            <Label>Coaching Duration (HH:MM:SS)</Label>
            <div className="flex items-center gap-2">
              <Input type="number" min="0" value={hh} onChange={(e) => setHh(e.target.value)} className="w-20 text-center" />
              <span className="text-slate-400 text-xs">h</span>
              <Input type="number" min="0" max="59" value={mm} onChange={(e) => setMm(e.target.value)} className="w-20 text-center" />
              <span className="text-slate-400 text-xs">m</span>
            </div>
          </div>

          <div>
            <Label>Feedback to Agent</Label>
            <Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={3} placeholder="Provide feedback to the agent..." />
          </div>

          <div className="border border-slate-200 rounded-lg p-3 space-y-3">
            <div className="flex items-center gap-1.5 text-slate-700 font-medium text-sm"><Sparkles size={15} className="text-amber-500" /> Development Areas</div>
            <div><Label className="text-xs text-slate-500">Strength Points</Label><Textarea value={strengths} onChange={(e) => setStr(e.target.value)} rows={2} placeholder="What the agent did well..." /></div>
            <div><Label className="text-xs text-slate-500">Points Requiring Improvement</Label><Textarea value={weaknesses} onChange={(e) => setWeak(e.target.value)} rows={2} placeholder="Areas needing improvement..." /></div>
            <div><Label className="text-xs text-slate-500">Action Points for Improvement</Label><Textarea value={action_plan} onChange={(e) => setPlan(e.target.value)} rows={2} placeholder="Specific action items..." /></div>
          </div>

          <div>
            <Label>General Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Additional notes..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-emerald-600 hover:bg-emerald-700" disabled={saving} onClick={save}><Save size={16} className="mr-1" /> {saving ? "Saving..." : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}