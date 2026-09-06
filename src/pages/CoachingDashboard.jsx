import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { ClipboardList, CheckCircle2, XCircle, Clock } from "lucide-react";
import { resilientAll, usePolledData } from "@/lib/dataLoading";

const fmtDur = (mins) => {
  if (!mins) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

export default function CoachingDashboard() {
  const [records, setRecords] = useState([]);
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [coaches, setCoaches] = useState([]);

  const [fProject, setFProject] = useState("");
  const [fLob, setFLob] = useState("");
  const [fTask, setFTask] = useState("");
  const [fCoach, setFCoach] = useState("");
  const [fLeader, setFLeader] = useState("");
  const [fDateMode, setFDateMode] = useState("Day");
  const [fDate, setFDate] = useState("");

  const load = async () => {
    const [rows, p, l, u] = await resilientAll([
      base44.entities.Coaching.list("-created_date", 500),
      base44.entities.Project.filter({ status: "active" }),
      base44.entities.LOB.filter({ status: "active" }),
      base44.entities.UserProfile.filter({ status: "active" }),
    ]);
    setRecords(rows || []);
    setProjects(p || []);
    setLobs(l || []);
    setCoaches((u || []).filter((x) => ["Quality Coach", "Operation Team Leader", "Supervisor"].includes(x.role)));
  };
  usePolledData(load);

  const completed = useMemo(() => records.filter((r) => r.status === "completed"), [records]);

  const filtered = useMemo(() => completed.filter((r) => {
    if (fProject && r.project_id !== fProject) return false;
    if (fLob && r.lob_id !== fLob) return false;
    if (fTask && r.transaction_type_name !== fTask) return false;
    if (fCoach && r.assigned_coach_id !== fCoach) return false;
    if (fLeader && !(r.team_leader_id === fLeader || r.assigned_coach_name?.toLowerCase().includes(fLeader.toLowerCase()))) return false;
    if (fDate) {
      const d = r.completion_date ? new Date(r.completion_date) : null;
      if (!d) return false;
      const sel = new Date(fDate);
      if (fDateMode === "Day") {
        if (d.toISOString().slice(0, 10) !== fDate) return false;
      } else if (fDateMode === "Week") {
        const start = new Date(sel);
        start.setDate(start.getDate() - start.getDay());
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        if (d < start || d > end) return false;
      } else if (fDateMode === "Month") {
        if (d.getMonth() !== sel.getMonth() || d.getFullYear() !== sel.getFullYear()) return false;
      }
    }
    return true;
  }), [completed, fProject, fLob, fTask, fCoach, fLeader, fDate, fDateMode]);

  const withinSla = filtered.filter((r) => r.sla_status === "within_sla").length;
  const outsideSla = filtered.filter((r) => r.sla_status === "outside_sla" || r.sla_status === "overdue").length;
  const total = filtered.length;
  const slaPct = (withinSla + outsideSla) ? Math.round((withinSla / (withinSla + outsideSla)) * 100) : 0;

  const donutData = [
    { name: "SLA Met (YES)", value: withinSla, color: "#00C853" },
    { name: "SLA Missed (NO)", value: outsideSla, color: "#FF5252" },
  ];

  const byCoach = useMemo(() => {
    const map = {};
    filtered.forEach((r) => {
      const name = r.assigned_coach_name || "Unassigned";
      map[name] = map[name] || { name, sessions: 0, yes: 0, no: 0, duration: 0 };
      map[name].sessions++;
      if (r.sla_status === "within_sla") map[name].yes++;
      if (r.sla_status === "outside_sla" || r.sla_status === "overdue") map[name].no++;
      map[name].duration += r.duration_minutes || 0;
    });
    return Object.values(map).sort((a, b) => b.sessions - a.sessions);
  }, [filtered]);

  const barData = byCoach.map((c) => ({ name: c.name, sessions: c.sessions }));

  const exportData = (type) => {
    const headers = ["Coach", "Sessions", "SLA Yes", "SLA No", "SLA %", "Total Duration"];
    const rows = byCoach.map((c) => [c.name, c.sessions, c.yes, c.no, c.sessions ? Math.round((c.yes / c.sessions) * 100) + "%" : "0%", fmtDur(c.duration)]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `coaching-dashboard.${type}`; a.click();
    URL.revokeObjectURL(url);
  };

  const taskTypes = [...new Set(records.map((r) => r.transaction_type_name).filter(Boolean))];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Coaching Dashboard</h1>
          <p className="text-sm text-slate-500">Coaching KPIs and SLA tracking</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => exportData("csv")}>CSV</Button>
          <Button variant="outline" onClick={() => exportData("excel")}>Excel</Button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 flex flex-wrap gap-2 items-end">
        <FilterSelect label="Project" value={fProject} onChange={setFProject} options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <FilterSelect label="LOB" value={fLob} onChange={setFLob} options={lobs.filter((l) => !fProject || l.project_id === fProject).map((l) => ({ value: l.id, label: l.name }))} />
        <FilterSelect label="Task Type" value={fTask} onChange={setFTask} options={taskTypes.map((t) => ({ value: t, label: t }))} />
        <div>
          <Label className="text-xs text-slate-500">Coach Name</Label>
          <Input value={fCoach} onChange={(e) => setFCoach(e.target.value)} placeholder="Search..." className="h-9 w-40" />
        </div>
        <div>
          <Label className="text-xs text-slate-500">Team Leader</Label>
          <Input value={fLeader} onChange={(e) => setFLeader(e.target.value)} placeholder="Search..." className="h-9 w-40" />
        </div>
        <FilterSelect label="Date Filter" value={fDateMode} onChange={setFDateMode} options={[{ value: "Day", label: "Day" }, { value: "Week", label: "Week" }, { value: "Month", label: "Month" }]} />
        <div>
          <Label className="text-xs text-slate-500">Date</Label>
          <Input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} className="h-9 w-40" />
        </div>
        <Button variant="link" onClick={() => { setFProject(""); setFLob(""); setFTask(""); setFCoach(""); setFLeader(""); setFDate(""); }} className="text-emerald-600">Clear</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <KpiCard icon={<ClipboardList size={18} />} label="Total Coaching Sessions" value={total} />
        <KpiCard icon={<CheckCircle2 size={18} />} label="Coaching Completed Within SLA" value={withinSla} subtext="≤ 24 hours" accent="emerald" />
        <KpiCard icon={<XCircle size={18} />} label="Coaching Completed Outside SLA" value={outsideSla} subtext="> 24 hours" accent="rose" />
        <KpiCard icon={<Clock size={18} />} label="SLA Percentage" value={`${slaPct}%`} subtext={`SLA% = ${withinSla} / (${withinSla} + ${outsideSla}) x 100`} accent="amber" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <h2 className="font-semibold text-slate-800 mb-3">Coaching SLA Distribution</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={donutData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                  {donutData.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-center">
              <div className="text-lg font-semibold text-emerald-700">{withinSla} / Total YES</div>
              <div className="text-xs text-emerald-600">≤24h</div>
            </div>
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-center">
              <div className="text-lg font-semibold text-rose-700">{outsideSla} / Total NO</div>
              <div className="text-xs text-rose-600">&gt;24h</div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <h2 className="font-semibold text-slate-800 mb-3">Coach Performance</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, Math.max(8, ...barData.map((d) => d.sessions))]} />
                <YAxis type="category" dataKey="name" width={100} />
                <Tooltip />
                <Bar dataKey="sessions" fill="#5C6BC0" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                <th className="py-3 px-4">Coach</th>
                <th className="py-3 px-4">Sessions</th>
                <th className="py-3 px-4">SLA Yes</th>
                <th className="py-3 px-4">SLA No</th>
                <th className="py-3 px-4">SLA %</th>
                <th className="py-3 px-4">Total Duration</th>
              </tr>
            </thead>
            <tbody>
              {byCoach.map((c) => {
                const pct = c.sessions ? Math.round((c.yes / c.sessions) * 100) : 0;
                const pctColor = pct >= 80 ? "text-emerald-600" : pct >= 50 ? "text-orange-500" : "text-rose-600";
                return (
                  <tr key={c.name} className="border-b border-slate-100">
                    <td className="py-2.5 px-4 font-medium text-slate-800">{c.name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{c.sessions}</td>
                    <td className="py-2.5 px-4 text-emerald-600">{c.yes}</td>
                    <td className="py-2.5 px-4 text-rose-600">{c.no}</td>
                    <td className={`py-2.5 px-4 font-semibold ${pctColor}`}>{pct}%</td>
                    <td className="py-2.5 px-4 text-slate-600">{fmtDur(c.duration)}</td>
                  </tr>
                );
              })}
              {byCoach.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-slate-400">No coaching data.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ icon, label, value, subtext, accent }) {
  const color = accent === "rose" ? "text-rose-600" : accent === "emerald" ? "text-emerald-600" : accent === "amber" ? "text-amber-600" : "text-slate-900";
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="text-xs text-slate-500 uppercase">{label}</div>
        <span className="text-slate-400">{icon}</span>
      </div>
      <div className={`text-2xl font-semibold mt-1 ${color}`}>{value}</div>
      {subtext && <div className="text-xs text-slate-400 mt-0.5">{subtext}</div>}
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