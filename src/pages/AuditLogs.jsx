import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { usePolledData } from "@/lib/dataLoading";

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState("");
  const [module, setModule] = useState("");

  const load = async () => {
    const rows = await base44.entities.AuditLog.list("-created_date", 500);
    setLogs(rows || []);
  };
  usePolledData(load, { interval: 5000 });

  const filtered = logs.filter((l) => {
    if (module && l.module !== module) return false;
    if (search) {
      const q = search.toLowerCase();
      return l.action?.toLowerCase().includes(q) || l.user_name?.toLowerCase().includes(q) || l.record_id?.toLowerCase().includes(q);
    }
    return true;
  });
  const modules = [...new Set(logs.map((l) => l.module).filter(Boolean))];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Audit Logs</h1>
        <p className="text-sm text-slate-500">Complete trail of system actions.</p>
      </div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search action, user, record..." className="pl-9" />
        </div>
        <select value={module} onChange={(e) => setModule(e.target.value)} className="border border-slate-200 rounded-lg px-3 text-sm">
          <option value="">All modules</option>
          {modules.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
              <th className="py-3 px-4">Timestamp</th><th className="py-3 px-4">User</th><th className="py-3 px-4">Role</th><th className="py-3 px-4">Action</th><th className="py-3 px-4">Module</th><th className="py-3 px-4">Record</th><th className="py-3 px-4">Details</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((l) => (
              <tr key={l.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="py-2 px-4 text-slate-500 whitespace-nowrap">{new Date(l.created_date).toLocaleString()}</td>
                <td className="py-2 px-4 font-medium">{l.user_name || "—"}</td>
                <td className="py-2 px-4 text-slate-500">{l.user_role || "—"}</td>
                <td className="py-2 px-4">{l.action}</td>
                <td className="py-2 px-4 text-slate-600">{l.module}</td>
                <td className="py-2 px-4 text-slate-400 font-mono text-xs">{l.record_id?.slice(0, 8) || "—"}</td>
                <td className="py-2 px-4 text-slate-500 text-xs max-w-xs truncate">{l.new_value || l.reason || "—"}</td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-slate-400">No audit records.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}