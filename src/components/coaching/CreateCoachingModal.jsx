import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { logAudit } from "@/lib/qms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save } from "lucide-react";

export default function CreateCoachingModal({ projects, agents, lobs, profile, onClose, onCreated }) {
  const [projectId, setProjectId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [txnDetails, setTxnDetails] = useState("");
  const [evalDate, setEvalDate] = useState(new Date().toISOString().slice(0, 10));
  const [passFail, setPassFail] = useState("Failed");
  const [feedback, setFeedback] = useState("");
  const [hh, setHh] = useState("0");
  const [mm, setMm] = useState("0");
  const [ss, setSs] = useState("0");
  const [saving, setSaving] = useState(false);

  const agent = agents.find((a) => a.user_id === agentId || a.id === agentId);
  const project = projects.find((p) => p.id === projectId);
  const agentLobs = lobs.filter((l) => !projectId || l.project_id === projectId);

  const save = async () => {
    if (!projectId || !agentId) { alert("Please select a project and agent."); return; }
    setSaving(true);
    try {
      const duration_minutes = Math.round((Number(hh) * 3600 + Number(mm) * 60 + Number(ss)) / 60);
      const now = new Date().toISOString();
      const rec = await base44.entities.Coaching.create({
        case_id: `C-${Date.now().toString().slice(-6)}`,
        agent_id: agent?.user_id || agentId,
        agent_name: agent?.full_name || "—",
        project_id: projectId,
        project_name: project?.name || "",
        lob_id: agent?.lob_ids?.[0] || "",
        lob_name: "",
        transaction_type_name: txnDetails,
        assigned_coach_id: profile?.user_id || "",
        assigned_coach_name: profile?.full_name || "",
        status: "completed",
        start_time: new Date(evalDate).toISOString(),
        end_time: now,
        completion_date: now,
        duration_minutes,
        details: `Pass/Fail: ${passFail}\n${feedback}`,
        strengths: "",
        weaknesses: "",
        action_plan: "",
        sla_status: "within_sla",
      });
      await logAudit({ action: "Coaching created", module: "Coaching", record_id: rec.id, new_value: { projectId, agentId, passFail } });
      onCreated();
      onClose();
    } catch (e) {
      alert("Failed to create coaching: " + (e.message || e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Create Coaching Session</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Project <span className="text-rose-500">*</span></Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger><SelectValue placeholder="Select project..." /></SelectTrigger>
                <SelectContent>
                  {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Agent Name <span className="text-rose-500">*</span></Label>
              <Select value={agentId} onValueChange={setAgentId}>
                <SelectTrigger><SelectValue placeholder="Select agent..." /></SelectTrigger>
                <SelectContent>
                  {agents.map((a) => <SelectItem key={a.id} value={a.user_id || a.id}>{a.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="bg-slate-50 rounded-lg p-3 space-y-1 text-sm">
            <div><span className="text-slate-500">Coach: </span><span className="text-slate-800 font-medium">{profile?.full_name || "—"}</span></div>
            <div><span className="text-slate-500">Team Leader: —</span></div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Transaction Details</Label>
              <Input value={txnDetails} onChange={(e) => setTxnDetails(e.target.value)} placeholder="Transaction link/ID..." />
            </div>
            <div>
              <Label>Evaluation Date</Label>
              <Input type="date" value={evalDate} onChange={(e) => setEvalDate(e.target.value)} />
            </div>
          </div>

          <div>
            <Label>Pass / Fail</Label>
            <div className="flex gap-2">
              <Button variant={passFail === "Pass" ? "default" : "outline"} className={passFail === "Pass" ? "bg-emerald-600 hover:bg-emerald-700" : ""} onClick={() => setPassFail("Pass")}>Pass</Button>
              <Button variant={passFail === "Failed" ? "default" : "outline"} className={passFail === "Failed" ? "bg-emerald-600 hover:bg-emerald-700" : ""} onClick={() => setPassFail("Failed")}>Failed</Button>
            </div>
          </div>

          <div>
            <Label>Feedback to Agent</Label>
            <Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Provide feedback..." rows={4} />
          </div>

          <div>
            <Label>Coaching Duration (HH:MM:SS)</Label>
            <div className="flex items-center gap-2">
              <Input type="number" min="0" value={hh} onChange={(e) => setHh(e.target.value)} className="w-16 text-center" />
              <span className="text-slate-400">:</span>
              <Input type="number" min="0" max="59" value={mm} onChange={(e) => setMm(e.target.value)} className="w-16 text-center" />
              <span className="text-slate-400">:</span>
              <Input type="number" min="0" max="59" value={ss} onChange={(e) => setSs(e.target.value)} className="w-16 text-center" />
            </div>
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