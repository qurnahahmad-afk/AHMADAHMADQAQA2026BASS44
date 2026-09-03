import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, logAudit } from "@/lib/qms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { AlertTriangle, Trash2, RefreshCw, FileText, ShieldCheck, BarChart3, Search, LayoutGrid, Users, CheckCircle2 } from "lucide-react";
import { resilientAll, usePolledData } from "@/lib/dataLoading";

const MODULES = [
  { key: "Evaluations", icon: FileText, entity: "Evaluation" },
  { key: "Repeated Failure", icon: AlertTriangle, entity: "RFCase" },
  { key: "Calibration", icon: ShieldCheck, entity: "CalibrationSession" },
  { key: "Reports", icon: BarChart3, entity: null },
  { key: "Analysis", icon: Search, entity: null },
  { key: "Dashboard", icon: LayoutGrid, entity: null },
  { key: "Agent Performance & Coaching", icon: Users, entity: "Coaching" },
];

export default function DataClearance() {
  const { profile } = useProfile();
  const [counts, setCounts] = useState({});
  const [selected, setSelected] = useState([]);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [logs, setLogs] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [running, setRunning] = useState(false);

  const load = async () => {
    const c = {};
    await resilientAll(MODULES.map(async (m) => {
      if (m.entity) {
        try { const r = await base44.entities[m.entity].list("-created_date", 5000); c[m.key] = (r || []).length; }
        catch { c[m.key] = 0; }
      } else { c[m.key] = 0; }
    }));
    setCounts(c);
    try { setLogs((await base44.entities.DataClearanceLog.list("-created_date", 100)) || []); }
    catch { setLogs([]); }
  };
  usePolledData(load);

  const canManage = hasPermission(profile, "Manage Users");

  const toggle = (k) => setSelected((s) => s.includes(k) ? s.filter((x) => x !== k) : [...s, k]);

  const review = () => {
    if (!selected.length || !date || !reason.trim()) { alert("Select at least one module, a date, and provide a reason."); return; }
    setConfirm({ selected, date, reason });
  };

  const runClearance = async () => {
    setRunning(true);
    let total = 0;
    const cutoff = new Date(date + "T23:59:59");
    for (const m of MODULES) {
      if (!m.entity || !selected.includes(m.key)) continue;
      try {
        const records = await base44.entities[m.entity].list("-created_date", 5000);
        const toDelete = (records || []).filter((r) => new Date(r.created_date) <= cutoff);
        if (toDelete.length) await Promise.allSettled(toDelete.map((r) => base44.entities[m.entity].delete(r.id)));
        total += toDelete.length;
      } catch (e) { /* skip */ }
    }
    const log = await base44.entities.DataClearanceLog.create({
      administrator_name: profile?.full_name || "Administrator",
      modules: selected,
      date_filter: date,
      records_deleted: total,
      reason: reason.trim(),
    });
    await logAudit({ action: "Data clearance", module: "Data Clearance", record_id: log.id, new_value: { modules: selected, date_filter: date, records: total, reason: reason.trim() } });
    setRunning(false); setConfirm(null);
    setSelected([]); setDate(""); setReason("");
    load();
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Data Clearance</h1>
        <p className="text-sm text-slate-500 mt-0.5">Permanently remove historical operational data — configuration, users, and settings are preserved.</p>
      </div>

      <div className="rounded-xl border border-red-200 bg-[#fff0f0] p-4 flex gap-3">
        <AlertTriangle className="text-red-500 shrink-0 mt-0.5" size={20} />
        <div>
          <div className="font-semibold text-red-600 text-sm">This action is irreversible</div>
          <p className="text-sm text-red-700/80 mt-1">Data clearance permanently deletes operational records. System configuration, user accounts, projects, and settings will not be affected. Every clearance operation is recorded in the Audit History.</p>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Select Modules to Clear</h2>
            <p className="text-xs text-slate-500">Choose one or more modules. Records on or before the selected date will be permanently deleted.</p>
          </div>
          <span className="text-xs px-2 py-1 rounded-full bg-slate-100 text-slate-500">{MODULES.length} types available</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
          {MODULES.map((m) => {
            const Icon = m.icon;
            const on = selected.includes(m.key);
            return (
              <button key={m.key} type="button" onClick={() => canManage && toggle(m.key)} disabled={!canManage}
                className={`text-left rounded-xl border p-3 transition ${on ? "border-emerald-400 bg-emerald-50/50 ring-1 ring-emerald-200" : "border-slate-200 bg-white hover:border-slate-300"} ${!canManage ? "opacity-60 cursor-not-allowed" : ""}`}>
                <div className="flex items-center justify-between">
                  <Icon size={18} className={on ? "text-emerald-600" : "text-slate-500"} />
                  {on && <CheckCircle2 size={16} className="text-emerald-500" />}
                </div>
                <div className="mt-2 font-medium text-slate-800 text-sm">{m.key}</div>
                <div className="text-xs text-slate-500">{counts[m.key] ?? 0} total records</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label>Clear Data On or Before Date <span className="text-red-500">*</span></Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1" disabled={!canManage} />
          <p className="text-xs text-slate-500 mt-1">All records in the selected module(s) with a date on or before this will be permanently deleted.</p>
        </div>
        <div>
          <Label>Reason for Data Clearance <span className="text-red-500">*</span></Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Explain why this data is being cleared (required for audit history)..." className="mt-1" disabled={!canManage} />
        </div>
      </div>
      <Button className="bg-[#6cbfb0] hover:bg-[#5aa89b] text-white" onClick={review} disabled={!canManage}>
        <Trash2 size={16} className="mr-1" /> Review & Confirm
      </Button>

      <div>
        <div className="flex items-center gap-2 mb-2">
          <RefreshCw size={16} className="text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-800">Clearance History</h2>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                <th className="py-3 px-4">Administrator</th>
                <th className="py-3 px-4">Modules</th>
                <th className="py-3 px-4">Date Filter</th>
                <th className="py-3 px-4">Records</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Date & Time</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-slate-100">
                  <td className="py-2.5 px-4 text-slate-700">{l.administrator_name}</td>
                  <td className="py-2.5 px-4">
                    <div className="flex flex-wrap gap-1">
                      {(l.modules || []).map((m) => <span key={m} className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">{m}</span>)}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{l.date_filter ? new Date(l.date_filter).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "—"}</td>
                  <td className="py-2.5 px-4 font-semibold text-red-600">{l.records_deleted}</td>
                  <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate">{l.reason}</td>
                  <td className="py-2.5 px-4 text-slate-500">{new Date(l.created_date).toLocaleString("en-US", { month: "short", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                </tr>
              ))}
              {logs.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-slate-400">No clearance history yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={!!confirm} onOpenChange={() => !running && setConfirm(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Confirm Data Clearance</DialogTitle></DialogHeader>
          <DialogDescription>This will permanently delete records on or before {confirm?.date} from the selected modules. This cannot be undone.</DialogDescription>
          <div className="space-y-2 text-sm py-2">
            <div><span className="text-slate-500">Modules:</span> {confirm?.selected?.join(", ")}</div>
            <div><span className="text-slate-500">Date filter:</span> {confirm?.date}</div>
            <div><span className="text-slate-500">Reason:</span> {confirm?.reason}</div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)} disabled={running}>Cancel</Button>
            <Button variant="destructive" onClick={runClearance} disabled={running}>{running ? "Clearing..." : "Confirm & Delete"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}