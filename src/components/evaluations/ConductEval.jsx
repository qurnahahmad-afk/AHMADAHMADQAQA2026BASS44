import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Timer, ChevronRight, ChevronLeft, Info, CheckCircle2 } from "lucide-react";
import { formatDuration, defaultScorecardStructure } from "@/lib/qms";
import { emptyMetadata } from "@/lib/scorecardOptions";
import MetadataFields from "@/components/evaluations/MetadataFields";
import CallDetailsFields from "@/components/evaluations/CallDetailsFields";

const STEPS = [
  { key: "attributes", label: "Scorecard Attributes" },
  { key: "metadata", label: "Metadata & Review" },
];

export default function ConductEval({ evaluation, structure, onClose, onSubmit }) {
  const [responses, setResponses] = useState(evaluation.responses || []);
  const [metadata, setMetadata] = useState({ ...emptyMetadata(), ...(evaluation.metadata || {}) });
  const [elapsed, setElapsed] = useState(0);
  const [notes, setNotes] = useState(evaluation.notes || []);
  const [newNote, setNewNote] = useState("");
  const [step, setStep] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setElapsed(Math.round((new Date() - new Date(evaluation.start_time)) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  const setResp = (attrId, value) => {
    setResponses((rs) => {
      const exists = rs.find((r) => r.attribute_id === attrId);
      if (exists) return rs.map((r) => (r.attribute_id === attrId ? { ...r, value } : r));
      return [...rs, { attribute_id: attrId, value }];
    });
  };

  const setNote = (attrId, note) => {
    setResponses((rs) => {
      const exists = rs.find((r) => r.attribute_id === attrId);
      if (exists) return rs.map((r) => (r.attribute_id === attrId ? { ...r, note } : r));
      return [...rs, { attribute_id: attrId, value: "", note }];
    });
  };

  const addNote = () => {
    if (!newNote.trim()) return;
    setNotes((n) => [...n, { text: newNote, user: evaluation.evaluator_name, time: new Date().toISOString() }]);
    setNewNote("");
  };

  const totalInGiven = (structure?.sections || []).reduce((sum, s) => sum + (s.attributes?.length || 0), 0);
  const effectiveStructure = (structure && totalInGiven > 0) ? structure : defaultScorecardStructure();

  const sections = effectiveStructure?.sections || [];
  const scoring = effectiveStructure?.scoring || { basePass: 100, baseFail: 30, softskillPenalty: 5, softskillFailThreshold: 4 };
  const rawFormulas = Array.isArray(effectiveStructure?.formulas)
    ? effectiveStructure.formulas.map((f) => (typeof f === "string" ? { name: "Formula", expression: f } : f))
    : Object.entries(effectiveStructure?.formulas || {}).map(([k, v]) => ({ name: k, expression: v }));
  
  const formulaList = rawFormulas.filter((f) => f && (f.name?.trim() || f.label?.trim() || f.expression?.trim() || f.formula?.trim()));

  const totalAttrs = sections.reduce((s, sec) => s + (sec.attributes?.length || 0), 0);
  const answered = responses.filter((r) => r.value).length;
  const noWithoutNote = responses.filter((r) => r.value === "no" && !(r.note && r.note.trim())).length;
  const callDetailsValid = !!((metadata.transaction_date || metadata.email_date) && metadata.call_duration && metadata.monitoring_type);
  const canProceed = answered === totalAttrs && noWithoutNote === 0 && callDetailsValid;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Timer size={18} className="text-indigo-600" /> Evaluation — {evaluation.case_id}</DialogTitle>
        </DialogHeader>

        {/* Step indicator */}
        <div className="flex items-center gap-2">
          {STEPS.map((s, i) => (
            <React.Fragment key={s.key}>
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium ${i === step ? "bg-indigo-600 text-white" : i < step ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                {i < step ? <CheckCircle2 size={14} /> : <span className="w-4 text-center">{i + 1}</span>}
                {s.label}
              </div>
              {i < STEPS.length - 1 && <ChevronRight size={14} className="text-slate-300" />}
            </React.Fragment>
          ))}
        </div>

        <div className="flex items-center gap-4 text-sm bg-indigo-50 rounded-lg p-3">
          <div><span className="text-slate-500">Agent:</span> <span className="font-medium">{evaluation.agent_name}</span></div>
          <div><span className="text-slate-500">Elapsed:</span> <span className="font-mono font-semibold text-indigo-700">{formatDuration(elapsed)}</span></div>
          <div><span className="text-slate-500">Version:</span> <span className="font-medium">{evaluation.scorecard_version}</span></div>
          <div className="ml-auto"><span className="text-slate-500">Answered:</span> <span className="font-medium">{answered}/{totalAttrs}</span></div>
        </div>

        {/* STEP 1: Attributes with definitions + formulas */}
        {step === 0 && (
          <div className="space-y-4">
            <CallDetailsFields metadata={metadata} setMetadata={setMetadata} />

            {/* Formulas info box */}
            <div className="border border-amber-200 bg-amber-50 rounded-lg p-3 space-y-1.5 shadow-xs">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 uppercase tracking-wide">
                <Info size={13} /> Scoring Formulas (Malomatia QA Model)
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-amber-900 font-mono">
                <span><strong>basePass:</strong> {scoring.basePass ?? 100}</span>
                <span><strong>baseFail:</strong> {scoring.baseFail ?? 30}</span>
                <span><strong>softskillPenalty:</strong> {scoring.softskillPenalty ?? 5}</span>
                <span><strong>softskillFailThreshold:</strong> {scoring.softskillFailThreshold ?? 4}</span>
              </div>
              {formulaList.length > 0 ? (
                <div className="space-y-0.5 pt-1 border-t border-amber-200/60">
                  {formulaList.map((f, i) => {
                    const label = f.name || f.label || f.key || "";
                    const expr = f.expression || f.formula || f.value || "";
                    if (!label && !expr) return null;
                    return (
                      <div key={i} className="text-xs text-amber-900">
                        {label && <code className="font-mono font-semibold">{label}: </code>}
                        <span className="font-mono">{expr}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-0.5 pt-1 border-t border-amber-200/60 text-xs text-amber-900 font-mono">
                  <div><span className="font-semibold">baseScore:</span> IF(criticalFailures = 0, 100, 30)</div>
                  <div><span className="font-semibold">callScore:</span> MAX(0, baseScore - softskillPenalty * softskillErrors)</div>
                  <div><span className="font-semibold">passFail:</span> IF(criticalFailures &gt;= 1, Failed, IF(softskillErrors &gt;= 4, Failed, Pass))</div>
                </div>
              )}
            </div>

            {sections.map((sec) => (
              <div key={sec.name} className="border border-slate-200 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-semibold text-slate-800">{sec.name}</h4>
                  <span className="text-xs text-slate-400">Weight: {sec.weight}</span>
                </div>
                <div className="space-y-2">
                  {(sec.attributes || []).map((attr) => {
                    const r = responses.find((x) => x.attribute_id === attr.id);
                    return (
                      <div key={attr.id} className="py-1.5 border-b border-slate-100 last:border-0">
                        <div className="flex items-center gap-3">
                          <div className="flex-1">
                            <div className="text-sm text-slate-700">{attr.name}</div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] uppercase text-slate-400">{attr.critical?.replace("_", " ")}</span>
                              {attr.weight != null && attr.weight !== 0 && <span className="text-[10px] text-slate-400">· wt {attr.weight}</span>}
                            </div>
                          </div>
                          <div className="flex gap-1">
                            {["yes", "no", "n/a"].map((v) => {
                              const active = r?.value === v;
                              const colorClass = active
                                ? v === "yes" ? "bg-emerald-500 text-white border-emerald-500"
                                  : v === "no" ? "bg-rose-500 text-white border-rose-500"
                                  : "bg-slate-400 text-white border-slate-400"
                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50";
                              const label = v === "yes" ? "Yes" : v === "no" ? "No" : "N/A";
                              return (
                                <button key={v} onClick={() => setResp(attr.id, v)}
                                  className={`px-3 py-1 text-xs rounded-md border ${colorClass}`}>
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        {attr.definition && (
                          <p className="text-xs text-slate-500 mt-1 ml-0 pl-0 leading-relaxed">{attr.definition}</p>
                        )}
                        {r?.value === "no" && (
                          <div className="mt-2">
                            <Label className="text-xs text-rose-600">Comment required for "No" <span className="text-rose-500">*</span></Label>
                            <Textarea
                              value={r?.note || ""}
                              onChange={(e) => setNote(attr.id, e.target.value)}
                              placeholder="Explain why this attribute failed..."
                              rows={2}
                              className="mt-1"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* STEP 2: Metadata + Notes + Submit */}
        {step === 1 && (
          <div className="space-y-4">
            <MetadataFields metadata={metadata} setMetadata={setMetadata} metadataOptions={effectiveStructure?.metadata_options} />

            <div className="border-t border-slate-200 pt-3">
              <Label>Notes</Label>
              <div className="flex gap-2 mt-1">
                <Input value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Add a note..." onKeyDown={(e) => e.key === "Enter" && addNote()} />
                <Button onClick={addNote}>Add</Button>
              </div>
              <div className="mt-2 space-y-1">
                {notes.map((n, i) => (
                  <div key={i} className="text-xs text-slate-600 bg-slate-50 rounded p-2"><span className="font-medium">{n.user}</span> · {new Date(n.time).toLocaleString()}: {n.text}</div>
                ))}
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="flex items-center justify-between">
          <div className="flex gap-2">
            {step > 0 && (
              <Button variant="outline" onClick={() => setStep(step - 1)}>
                <ChevronLeft size={16} /> Back
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            {step === 0 ? (
              <Button onClick={() => setStep(1)} disabled={!canProceed}>
                Next: Metadata <ChevronRight size={16} />
              </Button>
            ) : (
              <Button onClick={() => onSubmit(evaluation, responses, effectiveStructure, metadata)}>
                Submit Evaluation
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}