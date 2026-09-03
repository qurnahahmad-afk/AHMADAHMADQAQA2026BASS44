import React, { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ClipboardList, CheckCircle2, Clock, Calendar } from "lucide-react";
import { resilientAll, usePolledData } from "@/lib/dataLoading";

export default function ProgramRandomization() {
  const { profile } = useProfile();
  const [assignments, setAssignments] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [filterProject, setFilterProject] = useState("");
  const [projects, setProjects] = useState([]);

  const myId = profile?.user_id || profile?.id;

  const load = async () => {
    const [a, t, p] = await resilientAll([
      base44.entities.RandomizationAssignment.list("-created_date", 200),
      base44.entities.RandomizationTransaction.list("-created_date", 500),
      base44.entities.Project.filter({ status: "active" }),
    ]);
    setAssignments(a || []);
    setTransactions(t || []);
    setProjects(p || []);
  };

  usePolledData(load);

  // Filter assignments assigned to current user
  const myAssignments = useMemo(() => {
    return assignments.filter((a) => (a.assigned_to || []).includes(myId));
  }, [assignments, myId]);

  // Get all transactions assigned to me
  const myTransactions = useMemo(() => {
    return transactions.filter((t) => (t.assigned_to || []).includes(myId));
  }, [transactions, myId]);

  const filteredAssignments = filterProject
    ? myAssignments.filter((a) => a.project_id === filterProject)
    : myAssignments;

  const pendingCount = myTransactions.filter((t) => !t.evaluated).length;
  const completedCount = myTransactions.filter((t) => t.evaluated).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Program Randomization</h1>
        <p className="text-sm text-slate-500">Transactions assigned to you for evaluation</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-500 uppercase">Total Assigned</div>
            <ClipboardList size={18} className="text-indigo-500" />
          </div>
          <div className="text-2xl font-semibold mt-1 text-slate-900">{myTransactions.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-500 uppercase">Pending</div>
            <Clock size={18} className="text-amber-500" />
          </div>
          <div className="text-2xl font-semibold mt-1 text-amber-600">{pendingCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-500 uppercase">Completed</div>
            <CheckCircle2 size={18} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-semibold mt-1 text-emerald-600">{completedCount}</div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 flex flex-wrap gap-2 items-end">
        <div>
          <Label className="text-xs text-slate-500">Filter by Project</Label>
          <Select value={filterProject} onValueChange={setFilterProject}>
            <SelectTrigger className="h-9 w-48"><SelectValue placeholder="All projects" /></SelectTrigger>
            <SelectContent>
              {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {filterProject && <Button variant="link" onClick={() => setFilterProject("")} className="text-emerald-600">Clear</Button>}
      </div>

      <div className="space-y-3">
        {filteredAssignments.length === 0 && (
          <div className="text-center text-slate-400 py-12 bg-white rounded-xl border border-slate-200">
            No transactions assigned to you yet.
          </div>
        )}
        {filteredAssignments.map((a) => {
          const assignmentTxns = myTransactions.filter((t) => t.assignment_id === a.id);
          const evaluated = assignmentTxns.filter((t) => t.evaluated).length;
          const pending = assignmentTxns.filter((t) => !t.evaluated).length;
          const pct = assignmentTxns.length > 0 ? Math.round((evaluated / assignmentTxns.length) * 100) : 0;
          return (
            <div key={a.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="font-semibold text-slate-800">{a.project_name} / {a.lob_name}</div>
                  <div className="text-xs text-slate-500 flex items-center gap-3 mt-1">
                    <span><Calendar size={12} className="inline mr-1" /> Assigned: {new Date(a.assignment_date).toLocaleDateString()}</span>
                    <span>Start: {a.evaluation_start_date ? new Date(a.evaluation_start_date).toLocaleDateString() : "—"}</span>
                    <span>By: {a.assigned_by_name}</span>
                    {a.monitoring_type && <span className="px-2 py-0.5 rounded-full bg-slate-100">{a.monitoring_type}</span>}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-slate-600">{a.count} transactions</div>
                  <div className="text-xs text-slate-500">{evaluated} done · {pending} pending</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <span className="text-xs text-slate-600">{pct}%</span>
              </div>
              {assignmentTxns.length > 0 && (
                <div className="border border-slate-100 rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="text-left px-3 py-2">Transaction ID</th>
                        <th className="text-left px-3 py-2">Date</th>
                        <th className="text-left px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assignmentTxns.slice(0, 10).map((t) => (
                        <tr key={t.id} className="border-t border-slate-100">
                          <td className="px-3 py-2 font-medium text-slate-700">{t.transaction_id}</td>
                          <td className="px-3 py-2 text-slate-600">{t.transaction_date || "—"}</td>
                          <td className="px-3 py-2">
                            {t.evaluated ? (
                              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Evaluated</span>
                            ) : (
                              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">Pending</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {assignmentTxns.length > 10 && (
                        <tr><td colSpan={3} className="px-3 py-2 text-xs text-slate-400 text-center">...and {assignmentTxns.length - 10} more</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}