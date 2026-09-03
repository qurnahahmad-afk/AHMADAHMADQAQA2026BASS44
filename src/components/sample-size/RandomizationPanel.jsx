import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Shuffle, Upload, Share2, Users, CheckCircle2, Loader2 } from "lucide-react";
import { logAudit, notifyUser } from "@/lib/qms";

export default function RandomizationPanel({ projects, lobs, users, profile }) {
  const [projectId, setProjectId] = useState("");
  const [lobId, setLobId] = useState("");
  const [calcId, setCalcId] = useState("");
  const [calcs, setCalcs] = useState([]);
  const [allTransactions, setAllTransactions] = useState([]);
  const [pasteData, setPasteData] = useState("");
  const [uploading, setUploading] = useState(false);
  const [randomizing, setRandomizing] = useState(false);
  const [assignCount, setAssignCount] = useState("");
  const [assignDate, setAssignDate] = useState("");
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [assigning, setAssigning] = useState(false);
  const [assigned, setAssigned] = useState(false);

  const availableLobs = lobs.filter((l) => !projectId || l.project_id === projectId);
  const project = projects.find((p) => p.id === projectId);
  const lob = availableLobs.find((l) => l.id === lobId);
  const currentCalc = calcs.find((c) => c.id === calcId);

  useEffect(() => {
    if (projectId && lobId) {
      base44.entities.SampleSizeCalculation.filter({ project_id: projectId, lob_id: lobId, confirmed: true }, "-created_date", 50)
        .then(setCalcs)
        .catch(() => setCalcs([]));
    } else {
      setCalcs([]);
      setCalcId("");
    }
  }, [projectId, lobId]);

  const loadTransactions = async () => {
    if (!projectId || !lobId) { setAllTransactions([]); return; }
    const rows = await base44.entities.RandomizationTransaction.filter({ project_id: projectId, lob_id: lobId }, "-created_date", 500);
    setAllTransactions(rows || []);
  };

  useEffect(() => { loadTransactions(); }, [projectId, lobId]);

  const handleUpload = async () => {
    if (!projectId || !lobId || !pasteData.trim()) return;
    setUploading(true);
    try {
      const lines = pasteData.trim().split("\n").map((l) => l.trim()).filter(Boolean);
      const records = lines.map((line) => {
        const parts = line.split(/[,\t]/).map((p) => p.trim());
        return {
          project_id: projectId,
          project_name: project?.name || "",
          lob_id: lobId,
          lob_name: lob?.name || "",
          transaction_id: parts[0] || "",
          transaction_date: parts[1] || "",
          uploaded_date: new Date().toISOString(),
          selected_for_evaluation: false,
          evaluated: false,
          sample_size_calc_id: calcId || "",
          monitoring_type: currentCalc?.monitoring_type || "",
        };
      }).filter((r) => r.transaction_id);

      if (records.length > 0) {
        await base44.entities.RandomizationTransaction.bulkCreate(records);
        await logAudit({ action: "Transactions Uploaded", module: "Sample Size", new_value: { count: records.length, project: project?.name, lob: lob?.name } });
      }
      setPasteData("");
      setUploading(false);
      loadTransactions();
    } catch (e) {
      alert("Upload failed: " + (e.message || e));
      setUploading(false);
    }
  };

  const handleRandomize = async () => {
    if (!currentCalc || allTransactions.length === 0) return;
    setRandomizing(true);
    try {
      const sampleSize = currentCalc.sample_size || 0;
      const pool = allTransactions.filter((t) => !t.selected_for_evaluation && !t.assigned_to?.length);
      const shuffled = [...pool];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const selected = shuffled.slice(0, Math.min(sampleSize, shuffled.length));
      const updates = selected.map((t) => ({
        id: t.id,
        selected_for_evaluation: true,
        sample_size_calc_id: currentCalc.id,
        monitoring_type: currentCalc.monitoring_type || "",
      }));
      if (updates.length > 0) {
        await base44.entities.RandomizationTransaction.bulkUpdate(updates);
        await logAudit({ action: "Randomization Run", module: "Sample Size", new_value: { selected: selected.length, sample_size: sampleSize, project: project?.name, lob: lob?.name } });
      }
      setRandomizing(false);
      loadTransactions();
    } catch (e) {
      alert("Randomization failed: " + (e.message || e));
      setRandomizing(false);
    }
  };

  const toggleUser = (id) => {
    setSelectedUsers((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const handleAssign = async () => {
    if (!projectId || !lobId || selectedUsers.length === 0 || !assignCount) return;
    setAssigning(true);
    try {
      const count = Number(assignCount);
      const available = allTransactions.filter((t) => t.selected_for_evaluation && !t.assigned_to?.length);
      const toAssign = available.slice(0, Math.min(count, available.length));
      if (toAssign.length === 0) {
        alert("No transactions available to assign. Run randomization first.");
        setAssigning(false);
        return;
      }
      const userNames = selectedUsers.map((id) => users.find((u) => (u.user_id || u.id) === id)?.full_name).filter(Boolean);
      const now = new Date().toISOString();
      const assignment = await base44.entities.RandomizationAssignment.create({
        project_id: projectId,
        project_name: project?.name || "",
        lob_id: lobId,
        lob_name: lob?.name || "",
        transaction_ids: toAssign.map((t) => t.id),
        assigned_to: selectedUsers,
        assigned_to_names: userNames,
        assigned_by: profile?.user_id || profile?.id,
        assigned_by_name: profile?.full_name || "",
        assignment_date: now,
        evaluation_start_date: assignDate || now,
        count: toAssign.length,
        status: "pending",
        month: currentCalc?.month || "",
        monitoring_type: currentCalc?.monitoring_type || "",
        sample_size_calc_id: calcId || "",
      });
      const updates = toAssign.map((t) => ({
        id: t.id,
        assigned_to: selectedUsers,
        assigned_to_names: userNames,
        assignment_id: assignment.id,
        assignment_date: now,
      }));
      await base44.entities.RandomizationTransaction.bulkUpdate(updates);
      for (const userId of selectedUsers) {
        await notifyUser(userId, "Transactions Assigned for Evaluation", `${toAssign.length} transactions from ${project?.name} / ${lob?.name} have been assigned to you for evaluation.`, "randomization", assignment.id, "RandomizationAssignment");
      }
      await logAudit({ action: "Transactions Assigned", module: "Sample Size", record_id: assignment.id, new_value: { count: toAssign.length, assigned_to: userNames } });
      setAssigning(false);
      setAssigned(true);
      setSelectedUsers([]);
      setAssignCount("");
      setAssignDate("");
      loadTransactions();
      setTimeout(() => setAssigned(false), 3000);
    } catch (e) {
      alert("Assignment failed: " + (e.message || e));
      setAssigning(false);
    }
  };

  const selectedForEval = allTransactions.filter((t) => t.selected_for_evaluation);
  const unassigned = selectedForEval.filter((t) => !t.assigned_to?.length);
  const assignedTxCount = allTransactions.filter((t) => t.assigned_to?.length).length;

  const assignableUsers = users.filter((u) =>
    ["Quality Coach", "Quality Expert", "Operation Team Leader", "Supervisor", "Manager"].includes(u.role)
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shuffle size={18} className="text-indigo-600" /> Transaction Randomization</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>Project *</Label>
              <Select value={projectId} onValueChange={(v) => { setProjectId(v); setLobId(""); setCalcId(""); }}>
                <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                <SelectContent>
                  {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>LOB *</Label>
              <Select value={lobId} onValueChange={setLobId} disabled={!projectId}>
                <SelectTrigger><SelectValue placeholder={projectId ? "Select LOB" : "Select project first"} /></SelectTrigger>
                <SelectContent>
                  {availableLobs.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Sample Size Calculation</Label>
              <Select value={calcId} onValueChange={setCalcId} disabled={!lobId || calcs.length === 0}>
                <SelectTrigger><SelectValue placeholder={calcs.length ? "Select calculation" : "No calcs found"} /></SelectTrigger>
                <SelectContent>
                  {calcs.map((c) => <SelectItem key={c.id} value={c.id}>{c.lob_name} — n={c.sample_size} ({c.month} {c.year})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {currentCalc && (
            <div className="bg-indigo-50 rounded-lg p-3 text-sm text-indigo-800 flex items-center gap-2">
              <CheckCircle2 size={16} />
              Sample size for {currentCalc.lob_name}: <strong>{currentCalc.sample_size}</strong> transactions needed ({currentCalc.precision}% precision, {currentCalc.degree_of_confidence}% confidence)
            </div>
          )}

          <div className="border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2 font-medium text-slate-700 text-sm">
              <Upload size={16} className="text-indigo-600" /> Upload Daily Transactions
            </div>
            <p className="text-xs text-slate-500">Paste transactions (one per line): <code className="bg-slate-100 px-1 rounded">TransactionID,Date</code> or tab-separated. Date format: YYYY-MM-DD.</p>
            <Textarea
              value={pasteData}
              onChange={(e) => setPasteData(e.target.value)}
              rows={5}
              placeholder={"TXN001,2026-08-23\nTXN002,2026-08-23\nTXN003,2026-08-24"}
              disabled={!projectId || !lobId}
            />
            <Button onClick={handleUpload} disabled={!projectId || !lobId || !pasteData.trim() || uploading}>
              {uploading ? <><Loader2 size={14} className="mr-1 animate-spin" /> Uploading...</> : <><Upload size={14} className="mr-1" /> Upload Transactions</>}
            </Button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-50 rounded-lg p-3">
              <div className="text-xs text-slate-500">Total Uploaded</div>
              <div className="text-xl font-bold text-slate-700">{allTransactions.length}</div>
            </div>
            <div className="bg-amber-50 rounded-lg p-3">
              <div className="text-xs text-slate-500">Selected for Eval</div>
              <div className="text-xl font-bold text-amber-700">{selectedForEval.length}</div>
            </div>
            <div className="bg-indigo-50 rounded-lg p-3">
              <div className="text-xs text-slate-500">Unassigned</div>
              <div className="text-xl font-bold text-indigo-700">{unassigned.length}</div>
            </div>
            <div className="bg-emerald-50 rounded-lg p-3">
              <div className="text-xs text-slate-500">Assigned</div>
              <div className="text-xl font-bold text-emerald-700">{assignedTxCount}</div>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <Button onClick={handleRandomize} disabled={!currentCalc || allTransactions.length === 0 || randomizing} className="bg-violet-600 hover:bg-violet-700">
              {randomizing ? <><Loader2 size={14} className="mr-1 animate-spin" /> Randomizing...</> : <><Shuffle size={14} className="mr-1" /> Run Randomization</>}
            </Button>
            {currentCalc && <span className="text-sm text-slate-500">Will select {Math.min(currentCalc.sample_size || 0, allTransactions.filter((t) => !t.selected_for_evaluation).length)} of {allTransactions.filter((t) => !t.selected_for_evaluation).length} available</span>}
          </div>

          <div className="border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2 font-medium text-slate-700 text-sm">
              <Share2 size={16} className="text-indigo-600" /> Assign & Share with Evaluators
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <Label>Count to Assign</Label>
                <Input type="number" value={assignCount} onChange={(e) => setAssignCount(e.target.value)} placeholder={`Max: ${unassigned.length}`} disabled={unassigned.length === 0} />
              </div>
              <div>
                <Label>Evaluation Start Date</Label>
                <Input type="date" value={assignDate} onChange={(e) => setAssignDate(e.target.value)} />
              </div>
              <div>
                <Label>Available</Label>
                <div className="text-sm text-slate-600 mt-2">{unassigned.length} transactions ready to assign</div>
              </div>
            </div>
            <div>
              <Label className="mb-2 block"><Users size={14} className="inline mr-1" /> Select Evaluators (multiple)</Label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 border border-slate-200 rounded-lg p-3 max-h-48 overflow-y-auto">
                {assignableUsers.length === 0 && <div className="text-sm text-slate-400">No assignable users found (Quality Coach, Quality Expert, Operation Team Leader, Supervisor, Manager).</div>}
                {assignableUsers.map((u) => (
                  <label key={u.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={selectedUsers.includes(u.user_id || u.id)} onCheckedChange={() => toggleUser(u.user_id || u.id)} />
                    <span className="text-slate-700">{u.full_name}</span>
                    <span className="text-xs text-slate-400">({u.role})</span>
                  </label>
                ))}
              </div>
            </div>
            <Button onClick={handleAssign} disabled={unassigned.length === 0 || selectedUsers.length === 0 || !assignCount || assigning} className="bg-emerald-600 hover:bg-emerald-700">
              {assigning ? <><Loader2 size={14} className="mr-1 animate-spin" /> Assigning...</> : assigned ? <><CheckCircle2 size={14} className="mr-1" /> Assigned!</> : <><Share2 size={14} className="mr-1" /> Assign & Share</>}
            </Button>
          </div>

          {selectedForEval.length > 0 && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700">Selected for Evaluation ({selectedForEval.length})</div>
              <div className="max-h-60 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50/50 text-xs text-slate-500 sticky top-0">
                    <tr>
                      <th className="text-left px-3 py-2">Transaction ID</th>
                      <th className="text-left px-3 py-2">Date</th>
                      <th className="text-left px-3 py-2">Assigned To</th>
                      <th className="text-left px-3 py-2">Evaluated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedForEval.map((t) => (
                      <tr key={t.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-medium text-slate-700">{t.transaction_id}</td>
                        <td className="px-3 py-2 text-slate-600">{t.transaction_date || "—"}</td>
                        <td className="px-3 py-2 text-slate-600">{(t.assigned_to_names || []).join(", ") || "—"}</td>
                        <td className="px-3 py-2">{t.evaluated ? <CheckCircle2 size={14} className="text-emerald-600" /> : <span className="text-slate-300">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}