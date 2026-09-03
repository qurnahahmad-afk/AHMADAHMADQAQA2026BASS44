import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ClipboardCheck, CheckCircle2, XCircle } from "lucide-react";

export default function InlineEvaluation({ rfCase, coachProfile, onSubmit, onCancel }) {
  const [forms, setForms] = useState([]);
  const [versions, setVersions] = useState([]);
  const [selectedForm, setSelectedForm] = useState(null);
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [structure, setStructure] = useState(null);
  const [responses, setResponses] = useState({});
  const [remarks, setRemarks] = useState("");
  const [caseId, setCaseId] = useState(`RF-EVAL-${Date.now().toString().slice(-6)}`);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const load = async () => {
      const [f, v] = await Promise.all([
        base44.entities.EvaluationForm.list("-created_date", 200),
        base44.entities.EvaluationFormVersion.list("-created_date", 200),
      ]);
      setForms(f || []);
      setVersions(v || []);
    };
    load();
  }, []);

  useEffect(() => {
    if (rfCase?.project_id) {
      const lobForms = forms.filter((f) => f.lob_id === rfCase.lob_id || f.project_id === rfCase.project_id);
      if (lobForms.length > 0) setSelectedForm(lobForms[0]);
    }
  }, [forms, rfCase]);

  useEffect(() => {
    if (selectedForm) {
      const formVersions = versions.filter((v) => v.form_id === selectedForm.id && v.active);
      if (formVersions.length > 0) {
        setSelectedVersion(formVersions[0]);
        setStructure(formVersions[0].structure);
      }
    }
  }, [selectedForm, versions]);

  const handleResponse = (attrId, value) => {
    setResponses({ ...responses, [attrId]: value });
  };

  const calculateScore = () => {
    if (!structure) return { overall: 0, passed: false, hasCritical: false };
    let totalWeight = 0;
    let earnedWeight = 0;
    let hasCritical = false;
    let criticalFailed = false;
    let nonCritErrors = 0;

    (structure.sections || []).forEach((section) => {
      (section.attributes || []).forEach((attr) => {
        const weight = Number(attr.weight || attr.points || 10);
        const resp = responses[attr.id];
        if (resp === "yes" || resp === "pass") {
          earnedWeight += weight;
        } else if (resp === "no" || resp === "fail") {
          if (attr.critical_type === "customer" || attr.critical_type === "business" || attr.critical_type === "compliance") {
            hasCritical = true;
            criticalFailed = true;
          } else {
            nonCritErrors++;
          }
        }
        if (attr.critical_type) hasCritical = true;
        totalWeight += weight;
      });
    });

    const overall = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
    const passed = !criticalFailed && overall >= (structure.passing_score || 80);
    return { overall, passed, hasCritical, nonCritErrors };
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    const { overall, passed, hasCritical, nonCritErrors } = calculateScore();

    const evalRecord = await base44.entities.Evaluation.create({
      case_id: caseId,
      agent_id: rfCase.agent_id,
      agent_name: rfCase.agent_name,
      employee_code: rfCase.employee_code,
      project_id: rfCase.project_id,
      project_name: rfCase.project_name,
      lob_id: rfCase.lob_id,
      lob_name: rfCase.lob_name,
      evaluator_id: coachProfile.user_id,
      evaluator_name: coachProfile.full_name,
      form_id: selectedForm?.id,
      scorecard_version: selectedVersion?.version,
      start_time: new Date(Date.now() - 600000).toISOString(),
      end_time: new Date().toISOString(),
      duration_seconds: 600,
      responses: Object.entries(responses).map(([attrId, val]) => ({ attribute_id: attrId, response: val })),
      overall_score: overall,
      has_customer_critical: hasCritical && Object.entries(responses).some(([_, v]) => v === "no"),
      non_critical_error_count: nonCritErrors,
      final_result: passed ? "passed" : "failed",
      status: "completed",
      notes: [{ text: `RF Evaluation - Remarks: ${remarks}`, author: coachProfile.full_name, date: new Date().toISOString() }],
    });

    await onSubmit({ evaluation: evalRecord, score: overall, passed, remarks });
    setSubmitting(false);
  };

  const allAnswered = structure && (structure.sections || []).every((section) =>
    (section.attributes || []).every((attr) => responses[attr.id] !== undefined)
  );

  return (
    <Dialog open onOpenChange={onCancel}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck size={20} className="text-blue-600" />
            Quality Evaluation — Repeated Failure
          </DialogTitle>
        </DialogHeader>

        <div className="bg-blue-50 rounded-lg p-3 border border-blue-200 text-sm space-y-1">
          <div><strong>Agent:</strong> {rfCase.agent_name}</div>
          <div><strong>RF Case:</strong> {rfCase.triggering_case_ids?.join(", ") || "—"}</div>
          <div><strong>Trigger Errors:</strong> {rfCase.triggering_error_types?.join(", ") || "—"}</div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Case ID *</Label>
            <Input value={caseId} onChange={(e) => setCaseId(e.target.value)} />
          </div>
          <div>
            <Label>Evaluation Form *</Label>
            <Select value={selectedForm?.id} onValueChange={(v) => setSelectedForm(forms.find((f) => f.id === v))}>
              <SelectTrigger><SelectValue placeholder="Select form" /></SelectTrigger>
              <SelectContent>
                {forms.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {structure && (
          <div className="space-y-3">
            {(structure.sections || []).map((section) => (
              <div key={section.id} className="bg-slate-50 rounded-lg border border-slate-200 p-3">
                <div className="font-semibold text-sm text-slate-700 mb-2">{section.name}</div>
                <div className="space-y-2">
                  {(section.attributes || []).map((attr) => (
                    <div key={attr.id} className="flex items-center justify-between gap-2 bg-white rounded-lg p-2 border border-slate-100">
                      <div className="flex-1">
                        <div className="text-sm text-slate-700">{attr.name || attr.label}</div>
                        {attr.critical_type && (
                          <span className={`text-xs px-1.5 py-0.5 rounded ${attr.critical_type === "customer" ? "bg-rose-50 text-rose-600" : attr.critical_type === "business" ? "bg-amber-50 text-amber-600" : "bg-purple-50 text-purple-600"}`}>
                            {attr.critical_type} critical
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        {["yes", "no", "na"].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleResponse(attr.id, opt)}
                            className={`px-3 py-1 rounded-md text-xs font-medium border transition ${responses[attr.id] === opt ? opt === "yes" ? "bg-emerald-500 text-white border-emerald-500" : opt === "no" ? "bg-rose-500 text-white border-rose-500" : "bg-slate-500 text-white border-slate-500" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"}`}
                          >
                            {opt === "yes" ? "Yes" : opt === "no" ? "No" : "N/A"}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div>
          <Label>Remarks (RF-based) *</Label>
          <Textarea
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Enter remarks based on repeated failure evaluation..."
            rows={3}
          />
        </div>

        {structure && allAnswered && (
          <div className={`rounded-lg p-3 flex items-center gap-2 ${calculateScore().passed ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
            {calculateScore().passed ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
            <div>
              <div className="font-semibold">Score: {calculateScore().overall}% — {calculateScore().passed ? "PASS" : "FAIL"}</div>
              {calculateScore().hasCritical && <div className="text-xs">Critical error detected</div>}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button disabled={!allAnswered || !remarks.trim() || submitting} onClick={handleSubmit} className="bg-blue-600 hover:bg-blue-700">
            {submitting ? "Submitting..." : "Submit Evaluation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}