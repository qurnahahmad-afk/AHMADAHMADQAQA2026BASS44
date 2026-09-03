import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { base44 } from "@/api/base44Client";
import { calculateScores, isEvaluationFailed, defaultScorecardStructure, canEditEvaluation, getEditWindowHours, logAudit } from "@/lib/qms";
import { emptyMetadata } from "@/lib/scorecardOptions";
import MetadataFields from "@/components/evaluations/MetadataFields";

export default function EditEvalModal({ evaluation, versions, settings, profile, onClose, onDone }) {
  const version = versions.find((v) => v.id === evaluation.scorecard_version_id);
  const structure = version?.structure || defaultScorecardStructure();
  const [responses, setResponses] = useState(evaluation.responses || []);
  const [metadata, setMetadata] = useState({ ...emptyMetadata(), ...(evaluation.metadata || {}) });
  const [reason, setReason] = useState("");

  const editable = canEditEvaluation(profile, evaluation, settings);
  const windowHours = getEditWindowHours(profile?.role, settings);
  const completedAt = new Date(evaluation.end_time || evaluation.created_date);
  const hoursSince = (new Date() - completedAt) / 3600000;

  const setResp = (attrId, value) => {
    setResponses((rs) => {
      const exists = rs.find((r) => r.attribute_id === attrId);
      if (exists) return rs.map((r) => (r.attribute_id === attrId ? { ...r, value } : r));
      return [...rs, { attribute_id: attrId, value }];
    });
  };

  const save = async () => {
    const scores = calculateScores(responses, structure);
    const failed = isEvaluationFailed(scores, settings);
    const newVal = { responses, metadata, ...scores, final_result: failed ? "failed" : "passed", status: "edited" };
    await base44.entities.Evaluation.update(evaluation.id, newVal);
    await logAudit({ action: "Evaluation edited", module: "Evaluations", record_id: evaluation.id, previous_value: evaluation.responses, new_value: responses, reason });
    onClose();
    onDone();
  };

  if (!editable) {
    const windowLabel = windowHours === Infinity ? "any time" : windowHours >= 24 ? `${windowHours / 24} days` : `${windowHours} hours`;
    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Locked</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-500">This evaluation was completed {Math.round(hoursSince)} hours ago. Your role can edit within {windowLabel} of completion. Only a higher-privileged role can edit it now.</p>
          <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Edit Evaluation — {evaluation.case_id}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {(structure.sections || []).map((sec) => (
            <div key={sec.name} className="border border-slate-200 rounded-lg p-3">
              <h4 className="font-semibold text-slate-800 mb-2">{sec.name}</h4>
              {(sec.attributes || []).map((attr) => {
                const r = responses.find((x) => x.attribute_id === attr.id);
                return (
                  <div key={attr.id} className="flex items-center gap-3 py-1.5">
                    <div className="flex-1 text-sm text-slate-700">{attr.name}</div>
                    {["yes", "no", "n/a"].map((v) => {
                      const active = r?.value === v;
                      const colorClass = active
                        ? v === "yes" ? "bg-emerald-500 text-white border-emerald-500"
                          : v === "no" ? "bg-rose-500 text-white border-rose-500"
                          : "bg-slate-400 text-white border-slate-400"
                        : "bg-white border-slate-200 text-slate-600";
                      const label = v === "yes" ? "Yes" : v === "no" ? "No" : "N/A";
                      return (
                        <button key={v} onClick={() => setResp(attr.id, v)}
                          className={`px-3 py-1 text-xs rounded-md border ${colorClass}`}>
                          {label}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))}
          <MetadataFields metadata={metadata} setMetadata={setMetadata} />
          <div><Label>Reason for change</Label><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Required" /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!reason} onClick={save}>Save Edit</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}