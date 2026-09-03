import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function StartEvalModal({ projects, lobs, agents, evals, transactionTypes, onClose, onStart }) {
  const [project_id, setPid] = useState("");
  const [lob_id, setLid] = useState("");
  const [agent_id, setAid] = useState("");
  const [transaction_type, setTt] = useState("");
  const [case_id, setCid] = useState("");
  const [error, setError] = useState("");

  const projectLobs = lobs.filter((l) => l.project_id === project_id);
  const availableTypes = (transactionTypes || []).filter((t) => !project_id || !t.project_id || t.project_id === project_id);

  const handleStart = () => {
    const cid = case_id.trim();
    if (!cid) return;
    // Case ID uniqueness — block in-progress and already-evaluated cases (calibration is exempt).
    const existing = evals.find((e) => (e.case_id || "").toLowerCase() === cid.toLowerCase());
    if (existing) {
      if (existing.status === "in_progress") {
        setError("This Case ID is currently under evaluation by another user.");
      } else {
        setError("This Case ID has already been evaluated.");
      }
      return;
    }
    setError("");
    onStart({ project_id, lob_id, agent_id, transaction_type, case_id: cid });
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Start Evaluation</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Project <span className="text-rose-500">*</span></Label>
            <Select value={project_id} onValueChange={(v) => { setPid(v); setLid(""); setTt(""); }}><SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger><SelectContent>
              {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent></Select>
          </div>
          <div><Label>LOB <span className="text-rose-500">*</span></Label>
            <Select value={lob_id} onValueChange={setLid}><SelectTrigger><SelectValue placeholder="Select LOB" /></SelectTrigger><SelectContent>
              {projectLobs.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
            </SelectContent></Select>
          </div>
          <div><Label>Transaction Type <span className="text-rose-500">*</span></Label>
            <Select value={transaction_type} onValueChange={setTt}><SelectTrigger><SelectValue placeholder="Select transaction type" /></SelectTrigger><SelectContent>
              {availableTypes.map((t) => <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>)}
            </SelectContent></Select>
          </div>
          <div><Label>Agent <span className="text-rose-500">*</span></Label>
            <Select value={agent_id} onValueChange={setAid}><SelectTrigger><SelectValue placeholder="Select agent" /></SelectTrigger><SelectContent>
              {agents.map((a) => <SelectItem key={a.id} value={a.id}>{a.full_name}</SelectItem>)}
            </SelectContent></Select>
          </div>
          <div><Label>Case ID <span className="text-rose-500">*</span></Label><Input value={case_id} onChange={(e) => setCid(e.target.value)} placeholder="Case ID" /></div>
          {error && <div className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-md p-2">{error}</div>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!project_id || !lob_id || !agent_id || !transaction_type || !case_id.trim()} onClick={handleStart}>Start</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}