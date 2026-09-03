import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, MinusCircle, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { defaultScorecardStructure } from "@/lib/qms";

export default function ViewEvalModal({ evaluation, onClose }) {
  const ev = evaluation;
  const [structure, setStructure] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!ev) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      let struct = null;
      try {
        if (ev.scorecard_version_id) {
          const versions = await base44.entities.EvaluationFormVersion.filter({ form_id: ev.form_id }, "-created_date", 20);
          const match = (versions || []).find((v) => v.id === ev.scorecard_version_id);
          if (match) struct = match.structure;
        }
        if (!struct && ev.form_id) {
          const versions = await base44.entities.EvaluationFormVersion.filter({ form_id: ev.form_id, active: true }, "-created_date", 5);
          if (versions && versions.length) struct = versions[0].structure;
        }
      } catch (e) {
        /* ignore */
      }
      if (!cancelled) {
        setStructure(struct || defaultScorecardStructure());
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [ev]);

  if (!ev) return null;

  const responses = ev.responses || [];
  const metadata = ev.metadata || {};

  // Build a map of attribute_id -> response
  const respMap = {};
  responses.forEach((r) => {
    const key = r.attribute_id || r.id || r.label || r.attribute || r.name;
    if (key) respMap[key] = r;
  });

  // Group responses by scorecard section
  const sections = structure?.sections || [];
  const grouped = sections.map((sec) => {
    const secResponses = (sec.attributes || []).map((attr) => {
      const r = respMap[attr.id] || respMap[attr.name];
      return r ? { ...r, attrName: attr.name, attrCritical: attr.critical } : null;
    }).filter(Boolean);
    return { section: sec, responses: secResponses };
  });

  // Collect any responses not matched to a section
  const matchedIds = new Set();
  grouped.forEach(({ responses }) => responses.forEach((r) => {
    const key = r.attribute_id || r.id || r.label || r.attribute || r.name;
    if (key) matchedIds.add(key);
  }));
  const unmatched = responses.filter((r) => {
    const key = r.attribute_id || r.id || r.label || r.attribute || r.name;
    return key && !matchedIds.has(key);
  });

  const renderResponseValue = (r) => {
    const v = r.value;
    const isYes = v === "Yes" || v === "Pass" || v === "yes";
    const isNo = v === "No" || v === "Fail" || v === "no";
    const isNa = v === "N/A" || v === "n/a" || v === "NA";
    return (
      <span className={`inline-flex items-center gap-1 ${isYes ? "text-emerald-600" : isNo ? "text-rose-600" : isNa ? "text-slate-400" : "text-slate-700"}`}>
        {isYes ? <CheckCircle2 size={14} /> : isNo ? <XCircle size={14} /> : <MinusCircle size={14} />}
        {v || "—"}
      </span>
    );
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Evaluation Details — {ev.case_id || "—"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Score summary */}
          <div className="bg-slate-50 rounded-lg p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div>
              <span className="text-slate-500 text-xs block">Agent</span>
              <span className="text-slate-800 font-medium">{ev.agent_name || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Project</span>
              <span className="text-slate-800 font-medium">{ev.project_name || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">LOB</span>
              <span className="text-slate-800 font-medium">{ev.lob_name || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Transaction</span>
              <span className="text-slate-800 font-medium">{ev.transaction_type_name || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Overall Score</span>
              <span className={`font-bold ${ev.final_result === "failed" ? "text-rose-600" : "text-emerald-600"}`}>
                {ev.overall_score != null ? `${ev.overall_score}%` : "—"}
              </span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Result</span>
              <Badge variant={ev.final_result === "failed" ? "destructive" : "default"} className="capitalize">
                {ev.final_result || "—"}
              </Badge>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Evaluator</span>
              <span className="text-slate-800 font-medium">{ev.evaluator_name || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Version</span>
              <span className="text-slate-800 font-medium">{ev.scorecard_version || "—"}</span>
            </div>
          </div>

          {/* Scorecard responses grouped by section */}
          {loading ? (
            <div className="flex items-center justify-center py-8 text-slate-400">
              <Loader2 className="animate-spin mr-2" size={18} /> Loading scorecard...
            </div>
          ) : (
            <div className="space-y-3">
              {grouped.map(({ section, responses: secResponses }, idx) => (
                <div key={idx} className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className={`px-4 py-2 text-sm font-semibold ${section.critical ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-700"}`}>
                    {section.name}
                    {section.critical && <span className="ml-2 text-xs font-normal text-rose-500">(Critical)</span>}
                  </div>
                  {secResponses.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-400 italic">No responses in this section.</div>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50/50 text-slate-600">
                        <tr>
                          <th className="text-left px-3 py-2 font-medium">Attribute</th>
                          <th className="text-left px-3 py-2 font-medium">Response</th>
                          <th className="text-left px-3 py-2 font-medium">Note</th>
                        </tr>
                      </thead>
                      <tbody>
                        {secResponses.map((r, i) => (
                          <tr key={i} className="border-t border-slate-100">
                            <td className="px-3 py-2 text-slate-700">{r.attrName || r.label || r.attribute || r.name || "—"}</td>
                            <td className="px-3 py-2">{renderResponseValue(r)}</td>
                            <td className="px-3 py-2 text-slate-500 text-xs">{r.note || r.comment || ""}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ))}
              {unmatched.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2 text-sm font-semibold bg-slate-100 text-slate-700">Other Responses</div>
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50/50 text-slate-600">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium">Attribute</th>
                        <th className="text-left px-3 py-2 font-medium">Response</th>
                        <th className="text-left px-3 py-2 font-medium">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {unmatched.map((r, i) => (
                        <tr key={i} className="border-t border-slate-100">
                          <td className="px-3 py-2 text-slate-700">{r.label || r.attribute || r.name || `Item ${i + 1}`}</td>
                          <td className="px-3 py-2">{renderResponseValue(r)}</td>
                          <td className="px-3 py-2 text-slate-500 text-xs">{r.note || r.comment || ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {responses.length === 0 && <div className="text-center text-slate-400 py-6 text-sm">No scorecard responses recorded.</div>}
            </div>
          )}

          {/* Metadata */}
          {Object.keys(metadata).length > 0 && (
            <div>
              <h3 className="font-semibold text-slate-800 mb-2">Call Metadata</h3>
              <div className="bg-slate-50 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
                {Object.entries(metadata).filter(([, v]) => v != null && v !== "").map(([k, v]) => (
                  <div key={k}>
                    <span className="text-slate-500 text-xs block capitalize">{k.replace(/_/g, " ")}</span>
                    <span className="text-slate-800 font-medium">{String(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          {ev.notes && ev.notes.length > 0 && (
            <div>
              <h3 className="font-semibold text-slate-800 mb-2">Notes</h3>
              <div className="space-y-2">
                {ev.notes.map((n, i) => (
                  <div key={i} className="bg-amber-50 rounded-md px-3 py-2 text-sm text-amber-800">
                    {n.text || n.content || JSON.stringify(n)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}