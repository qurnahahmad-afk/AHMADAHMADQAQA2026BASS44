import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save } from "lucide-react";

export default function NewSessionModal({ projects, transactionTypes, teamLeaders, profile, onClose, onCreate }) {
  const [project_id, setPid] = useState("");
  const [case_id, setCid] = useState("");
  const [transaction_type_id, setTid] = useState("");
  const [calibration_date, setCdate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [coach_team_leader_id, setCtlId] = useState("");

  const projectLobs = [];
  const create = () => {
    if (!project_id || !case_id) { alert("Please select a project and enter a Transaction ID."); return; }
    const tl = teamLeaders.find((t) => (t.user_id || t.id) === coach_team_leader_id);
    const tt = transactionTypes.find((t) => t.id === transaction_type_id);
    onCreate({
      project_id,
      case_id,
      transaction_type_id,
      transaction_type_name: tt?.name || "",
      calibration_date: new Date(calibration_date).toISOString(),
      notes,
      coach_team_leader_id,
      coach_team_leader_name: tl?.full_name || "",
      participant_ids: coach_team_leader_id ? [coach_team_leader_id] : [],
    });
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>New Calibration Session</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Project <span className="text-rose-500">*</span></Label>
            <Select value={project_id} onValueChange={setPid}>
              <SelectTrigger><SelectValue placeholder="Select project..." /></SelectTrigger>
              <SelectContent>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Transaction ID <span className="text-rose-500">*</span></Label>
            <Input value={case_id} onChange={(e) => setCid(e.target.value)} placeholder="Ticket/call ID" />
          </div>
          <div>
            <Label>Transaction Type</Label>
            <Select value={transaction_type_id} onValueChange={setTid}>
              <SelectTrigger><SelectValue placeholder="Select type..." /></SelectTrigger>
              <SelectContent>
                {transactionTypes.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Coach Team Leader</Label>
            <Select value={coach_team_leader_id} onValueChange={setCtlId}>
              <SelectTrigger><SelectValue placeholder="Assign coach team leader..." /></SelectTrigger>
              <SelectContent>
                {teamLeaders.map((t) => <SelectItem key={t.id} value={t.user_id || t.id}>{t.full_name} ({t.role})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Calibration Date</Label>
            <Input type="date" value={calibration_date} onChange={(e) => setCdate(e.target.value)} />
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-teal-600 hover:bg-teal-700" onClick={create}><Save size={16} className="mr-1" /> Create</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}