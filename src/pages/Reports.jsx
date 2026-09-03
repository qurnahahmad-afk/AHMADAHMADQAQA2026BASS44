import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission } from "@/lib/qms";
import { resilientAll, usePolledData } from "@/lib/dataLoading";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { ChevronDown, ChevronRight } from "lucide-react";

const COLUMN_GROUPS = [
  {
    name: "CALL INFO",
    columns: [
      { key: "evaluation_date", label: "Evaluation Date" },
      { key: "agent_name", label: "Agent Name" },
      { key: "lob_name", label: "LOB" },
      { key: "team_leader", label: "Team Leader" },
      { key: "coach", label: "Coach" },
      { key: "project_name", label: "Project" },
      { key: "overall_score", label: "Score" },
      { key: "final_result", label: "Pass/Fail" },
      { key: "transaction_type_name", label: "Task Type" },
      { key: "case_id", label: "Case ID" },
      { key: "duration_seconds", label: "Call Duration" },
    ],
  },
  {
    name: "ACCURACY",
    columns: [
      { key: "customer_critical_accuracy", label: "Customer Critical Accuracy %" },
      { key: "business_critical_accuracy", label: "Business Critical Accuracy %" },
      { key: "compliance", label: "Compliance Critical Accuracy %" },
      { key: "non_critical_accuracy", label: "Non-Critical Accuracy %" },
    ],
  },
  {
    name: "DIAGNOSTICS",
    columns: [
      { key: "has_customer_critical", label: "DSAT" },
      { key: "has_business_critical", label: "DSAT L1" },
      { key: "has_compliance_error", label: "FCR Solved" },
      { key: "non_critical_error_count", label: "Repeated" },
    ],
  },
  {
    name: "NARRATIVES",
    columns: [
      { key: "notes", label: "Quality Comments" },
    ],
  },
  {
    name: "METADATA",
    columns: [
      { key: "meta_monitoring_type", label: "Monitoring Type" },
      { key: "meta_transaction_date", label: "Transaction Date" },
      { key: "meta_call_duration", label: "Call Duration" },
      { key: "meta_core_issue_rca_l1", label: "RCA L1" },
      { key: "meta_core_issue_rca_l2", label: "RCA L2" },
      { key: "meta_core_issue_rca_l3", label: "RCA L3" },
      { key: "meta_service_mapping", label: "Service Mapping" },
      { key: "meta_service_mapping_l1", label: "Service Map L1" },
      { key: "meta_service_mapping_l2", label: "Service Map L2" },
      { key: "meta_service_mapping_l3", label: "Service Map L3" },
      { key: "meta_fcr", label: "FCR" },
      { key: "meta_fcr_l1", label: "FCR L1" },
      { key: "meta_fcr_l2", label: "FCR L2" },
      { key: "meta_fcr_l3", label: "FCR L3" },
      { key: "meta_csat", label: "CSAT" },
      { key: "meta_dsat_l1", label: "DSAT L1" },
      { key: "meta_dsat_l2", label: "DSAT L2" },
      { key: "meta_dsat_l3", label: "DSAT L3" },
      { key: "meta_aht", label: "AHT" },
      { key: "meta_aht_reason", label: "AHT Reason" },
      { key: "meta_hold", label: "Hold" },
      { key: "meta_hold_reason", label: "Hold Reason" },
      { key: "meta_sub_type", label: "Sub-Type" },
      { key: "meta_ticket_type", label: "Ticket Type" },
      { key: "meta_customer_verbatim", label: "Customer Verbatim" },
      { key: "meta_call_summary", label: "Call Summary" },
      { key: "meta_feedback_to_agent", label: "Feedback to Agent" },
      { key: "meta_comment", label: "Comment" },
    ],
  },
  {
    name: "META",
    columns: [
      { key: "created_date", label: "Created At" },
      { key: "evaluator_name", label: "Evaluator" },
    ],
  },
];

const DEFAULT_VISIBLE = ["evaluation_date", "agent_name", "lob_name", "coach", "project_name", "overall_score", "final_result"];

const getValue = (row, key, attrMap) => {
  if (key === "evaluation_date") return row.start_time || row.created_date;
  if (key === "coach") return row.evaluator_name;
  if (key === "team_leader") return "—";
  if (key.startsWith("attr_")) {
    const attrId = key.slice(5);
    return (row.responses || []).find((x) => x.attribute_id === attrId) || null;
  }
  if (key.startsWith("meta_")) {
    const metaKey = key.slice(5);
    return row.metadata?.[metaKey];
  }
  return row[key];
};

const formatVal = (row, key, attrMap) => {
  if (key.startsWith("attr_")) {
    const r = getValue(row, key);
    if (!r) return "—";
    const val = r.value ? r.value.toUpperCase() : "—";
    const note = r.note && r.note.trim() ? ` — ${r.note}` : "";
    return `${val}${note}`;
  }
  const v = getValue(row, key);
  if (v === undefined || v === null || v === "") return "—";
  if (key === "evaluation_date" || key === "created_date" || key === "meta_transaction_date") return new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  if (key === "duration_seconds") return v ? `${Math.round(v / 60)}m` : "—";
  if (key === "meta_call_duration") return v || "—";
  if (key.includes("accuracy") || key === "compliance") return `${v}%`;
  if (key === "overall_score") return `${v}%`;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (key === "notes") {
    if (!Array.isArray(v) || !v.length) return "—";
    return v.map((n) => `${n.user || ""}: ${n.text || n.content || ""}`).filter(Boolean).join(" | ");
  }
  return String(v);
};

export default function Reports() {
  const { profile } = useProfile();
  const [evals, setEvals] = useState([]);
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [formVersions, setFormVersions] = useState([]);

  const [fProject, setFProject] = useState("");
  const [fLob, setFLob] = useState("");
  const [fTask, setFTask] = useState("");
  const [fDateMode, setFDateMode] = useState("Day");
  const [fDate, setFDate] = useState("");

  const [visible, setVisible] = useState(DEFAULT_VISIBLE);
  const [collapsed, setCollapsed] = useState({});
  const [groupBy, setGroupBy] = useState("");
  const [summarize, setSummarize] = useState(false);

  const load = async () => {
    const [e, p, l, fv] = await resilientAll([
      base44.entities.Evaluation.filter({ status: "completed" }),
      base44.entities.Project.filter({ status: "active" }),
      base44.entities.LOB.filter({ status: "active" }),
      base44.entities.EvaluationFormVersion.filter({ active: true }),
    ]);
    setEvals(e || []); setProjects(p || []); setLobs(l || []); setFormVersions(fv || []);
  };
  const { loading } = usePolledData(load);

  const toggleCol = (key) => setVisible((v) => v.includes(key) ? v.filter((k) => k !== key) : [...v, key]);
  const toggleGroup = (name) => setCollapsed((c) => ({ ...c, [name]: !c[name] }));

  const taskTypes = useMemo(() => [...new Set(evals.map((e) => e.transaction_type_name).filter(Boolean))], [evals]);

  // Map attribute_id → { name, section } from active form version structures
  const attrMap = useMemo(() => {
    const map = {};
    (formVersions || []).forEach((fv) => {
      const sections = fv.structure?.sections || [];
      sections.forEach((sec) => {
        (sec.attributes || []).forEach((attr) => {
          if (attr.id && !map[attr.id]) map[attr.id] = { name: attr.name, section: sec.name };
        });
      });
    });
    return map;
  }, [formVersions]);

  const filtered = useMemo(() => {
    return evals.filter((e) => {
      if (fProject && e.project_id !== fProject) return false;
      if (fLob && e.lob_id !== fLob) return false;
      if (fTask && e.transaction_type_name !== fTask) return false;
      if (fDate) {
        const d = (e.start_time || e.created_date) ? new Date(e.start_time || e.created_date).toISOString().slice(0, 10) : "";
        if (d !== fDate) return false;
      }
      return true;
    });
  }, [evals, fProject, fLob, fTask, fDate]);

  // Collect unique attribute IDs used across filtered evaluations, build dynamic columns
  const attrColumns = useMemo(() => {
    const ids = new Set();
    filtered.forEach((e) => (e.responses || []).forEach((r) => r.attribute_id && ids.add(r.attribute_id)));
    return [...ids].map((id) => ({
      key: `attr_${id}`,
      label: attrMap[id]?.name || `Attr ${id.slice(-6)}`,
    }));
  }, [filtered, attrMap]);

  const allGroups = useMemo(() => {
    if (!attrColumns.length) return COLUMN_GROUPS;
    const attrGroup = { name: "ATTRIBUTES", columns: attrColumns };
    const idx = COLUMN_GROUPS.findIndex((g) => g.name === "DIAGNOSTICS");
    if (idx === -1) return [...COLUMN_GROUPS, attrGroup];
    return [...COLUMN_GROUPS.slice(0, idx), attrGroup, ...COLUMN_GROUPS.slice(idx)];
  }, [attrColumns]);

  const preview = useMemo(() => filtered.slice(0, 50), [filtered]);

  const groupedRows = useMemo(() => {
    if (!groupBy) return { rows: preview, groups: null };
    const map = {};
    preview.forEach((r) => {
      const k = formatVal(r, groupBy) || "—";
      map[k] = map[k] || [];
      map[k].push(r);
    });
    return { rows: preview, groups: map };
  }, [preview, groupBy]);

  const summary = useMemo(() => {
    if (!summarize || !filtered.length) return null;
    const count = filtered.length;
    const avg = filtered.reduce((s, e) => s + (e.overall_score || 0), 0) / count;
    const passRate = (filtered.filter((e) => e.final_result === "passed").length / count) * 100;
    return { count, avg: Math.round(avg * 10) / 10, passRate: Math.round(passRate) };
  }, [filtered, summarize]);

  const buildCsv = () => {
    const cols = visible;
    const header = cols.map((c) => allGroups.flatMap((g) => g.columns).find((x) => x.key === c)?.label || c);
    const data = filtered.map((r) => cols.map((c) => `"${String(formatVal(r, c, attrMap)).replace(/"/g, '""')}"`));
    return [header.join(","), ...data.map((r) => r.join(","))].join("\n");
  };

  const exportFile = (type) => {
    if (type === "pdf") {
      const win = window.open("", "_blank");
      win.document.write(`<html><head><title>Report</title><style>body{font-family:sans-serif;padding:20px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #ddd;padding:4px;text-align:left}h1{color:#008779}</style></head><body><h1>Quality Report</h1><table><tr>${visible.map((c) => `<th>${allGroups.flatMap((g) => g.columns).find((x) => x.key === c)?.label || c}</th>`).join("")}</tr>${filtered.map((r) => `<tr>${visible.map((c) => `<td>${formatVal(r, c, attrMap)}</td>`).join("")}</tr>`).join("")}</table></body></html>`);
      win.document.close(); win.print();
      return;
    }
    if (type === "excel") {
      const cols = visible.map((c) => allGroups.flatMap((g) => g.columns).find((x) => x.key === c)?.label || c);
      const rows = filtered.map((r) => visible.map((c) => formatVal(r, c, attrMap)));
      const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"><style>td,th{mso-number-format:"\\@";white-space:nowrap;font-family:Calibri;font-size:11px}th{background:#008779;color:#fff;font-weight:bold;border:1px solid #ccc}td{border:1px solid #ccc}</style></head><body><table><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</table></body></html>`;
      const blob = new Blob(["\uFEFF", html], { type: "application/vnd.ms-excel;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "report.xls"; a.click();
      URL.revokeObjectURL(url);
      return;
    }
    // CSV with UTF-8 BOM for clean Excel import
    const csv = "\uFEFF" + buildCsv();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "report.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  if (!hasPermission(profile, "View Reports")) {
    return <div className="text-center text-slate-400 py-20">You do not have permission to view reports.</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Reports</h1>
          <p className="text-sm text-slate-500">{filtered.length} rows</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => exportFile("csv")}>CSV</Button>
          <Button variant="outline" onClick={() => exportFile("excel")}>Excel</Button>
          <Button className="bg-[#008779] hover:bg-[#006d62]" onClick={() => exportFile("pdf")}>PDF</Button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 flex flex-wrap gap-2 items-end">
        <FilterSelect label="Project" value={fProject} onChange={setFProject} options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <FilterSelect label="LOB" value={fLob} onChange={setFLob} options={lobs.filter((l) => !fProject || l.project_id === fProject).map((l) => ({ value: l.id, label: l.name }))} />
        <FilterSelect label="Task Type" value={fTask} onChange={setFTask} options={taskTypes.map((t) => ({ value: t, label: t }))} />
        <FilterSelect label="Date Filter" value={fDateMode} onChange={setFDateMode} options={[{ value: "Day", label: "Day" }, { value: "Week", label: "Week" }, { value: "Month", label: "Month" }]} />
        <div>
          <Label className="text-xs text-slate-500">Date Value</Label>
          <Input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} className="h-9 w-40" />
        </div>
        <Button variant="link" onClick={() => { setFProject(""); setFLob(""); setFTask(""); setFDate(""); }} className="text-[#008779] ml-auto">Clear Filters</Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 shadow-sm p-3 max-h-[600px] overflow-y-auto">
          <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100">
            <h3 className="font-semibold text-slate-800 text-sm">Columns</h3>
            <button
              onClick={() => {
                const allKeys = allGroups.flatMap((g) => g.columns).map((c) => c.key);
                setVisible((v) => v.length === allKeys.length ? DEFAULT_VISIBLE : allKeys);
              }}
              className="text-xs font-medium text-[#008779] hover:underline"
            >
              {visible.length === allGroups.flatMap((g) => g.columns).length ? "Deselect All" : "Select All"}
            </button>
          </div>
          {allGroups.map((group) => (
            <div key={group.name} className="mb-2">
              <button onClick={() => toggleGroup(group.name)} className="flex items-center gap-1 text-xs font-semibold text-slate-600 uppercase w-full text-left py-1">
                {collapsed[group.name] ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                {group.name}
              </button>
              {!collapsed[group.name] && (
                <div className="ml-4 space-y-1.5">
                  {group.columns.map((col) => (
                    <label key={col.key} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                      <Checkbox checked={visible.includes(col.key)} onCheckedChange={() => toggleCol(col.key)} />
                      <span className="text-xs">{col.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="lg:col-span-9 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 flex flex-wrap gap-4 items-end">
            <div>
              <Label className="text-xs text-slate-500">Group & Summarize</Label>
              <Select value={groupBy} onValueChange={setGroupBy}>
                <SelectTrigger className="h-9 w-48"><SelectValue placeholder="No grouping" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={null}>No grouping</SelectItem>
                  {allGroups.flatMap((g) => g.columns).map((c) => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 mb-2">
              <Checkbox checked={summarize} onCheckedChange={(v) => setSummarize(!!v)} />
              Summarize (count, avg, pass rate)
            </label>
            {summary && (
              <div className="flex gap-3 text-xs ml-auto">
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">Count: {summary.count}</span>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">Avg: {summary.avg}%</span>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">Pass Rate: {summary.passRate}%</span>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-2 border-b border-slate-100 text-xs text-slate-500">Data Preview (first 50 rows)</div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                    {visible.map((c) => {
                      const label = allGroups.flatMap((g) => g.columns).find((x) => x.key === c)?.label || c;
                      return <th key={c} className="py-3 px-4 whitespace-nowrap">{label}</th>;
                    })}
                  </tr>
                </thead>
                <tbody>
                  {groupedRows.groups ? (
                    Object.entries(groupedRows.groups).map(([gname, grows]) => (
                      <React.Fragment key={gname}>
                        <tr className="bg-slate-100 font-semibold text-slate-800">
                          <td colSpan={visible.length} className="py-2 px-4">{gname} ({grows.length})</td>
                        </tr>
                        {grows.map((r, i) => (
                          <tr key={r.id || i} className="border-b border-slate-100 hover:bg-slate-50">
                            {visible.map((c) => <td key={c} className="py-2 px-4 whitespace-nowrap text-slate-700">{formatVal(r, c, attrMap)}</td>)}
                          </tr>
                        ))}
                      </React.Fragment>
                    ))
                  ) : (
                    groupedRows.rows.map((r, i) => (
                      <tr key={r.id || i} className="border-b border-slate-100 hover:bg-slate-50">
                        {visible.map((c) => {
                          const val = formatVal(r, c, attrMap);
                          const cls = c === "final_result" ? (val === "passed" ? "text-emerald-600" : "text-rose-600") : "text-slate-700";
                          return <td key={c} className={`py-2 px-4 whitespace-nowrap ${cls}`}>{c === "final_result" ? (val === "passed" ? "Pass" : "Failed") : val}</td>;
                        })}
                      </tr>
                    ))
                  )}
                  {groupedRows.rows.length === 0 && <tr><td colSpan={visible.length} className="py-8 text-center text-slate-400">No data.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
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
        <SelectTrigger className="h-9 w-40"><SelectValue placeholder={`All ${label === "Task Type" ? "" : label + "s"}`} /></SelectTrigger>
        <SelectContent>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}