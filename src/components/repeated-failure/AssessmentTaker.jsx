import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Star, CheckCircle2, XCircle, Award } from "lucide-react";

export default function AssessmentTaker({ assessment, onSubmit, onCancel }) {
  const [responses, setResponses] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleResponse = (qId, value) => {
    setResponses({ ...responses, [qId]: value });
  };

  const allAnswered = assessment.questions.every((q) => {
    const r = responses[q.id];
    if (q.type === "rating") return r !== undefined && r !== "";
    if (q.type === "essay" || q.type === "short_answer") return r && r.trim();
    return r !== undefined && r !== "";
  });

  const calculateScore = () => {
    let earned = 0;
    let total = 0;
    assessment.questions.forEach((q) => {
      total += Number(q.points) || 0;
      if (q.type === "multiple_choice" || q.type === "true_false") {
        if (responses[q.id] === q.correct_answer) earned += Number(q.points) || 0;
      }
    });
    return { earned, total, percentage: total > 0 ? Math.round((earned / total) * 100) : 0 };
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    const { earned, total, percentage } = calculateScore();
    const passed = percentage >= (assessment.passing_score || 80);
    await onSubmit({
      responses: assessment.questions.map((q) => ({
        question_id: q.id,
        question_text: q.text,
        type: q.type,
        answer: responses[q.id],
        correct: q.type === "multiple_choice" || q.type === "true_false" ? responses[q.id] === q.correct_answer : null,
      })),
      score: earned,
      max_score: total,
      percentage,
      result: passed ? "passed" : "failed",
    });
    setSubmitting(false);
  };

  return (
    <Dialog open onOpenChange={onCancel}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Award size={20} className="text-indigo-600" />
            {assessment.title || "Assessment"}
          </DialogTitle>
        </DialogHeader>

        <div className="bg-indigo-50 rounded-lg p-3 text-sm text-indigo-700 mb-3">
          <div className="flex items-center justify-between">
            <span>Passing Score: <strong>{assessment.passing_score}%</strong></span>
            <span>Total Questions: <strong>{assessment.questions.length}</strong></span>
          </div>
        </div>

        <div className="space-y-4">
          {assessment.questions.map((q, idx) => (
            <div key={q.id} className="bg-slate-50 rounded-lg border border-slate-200 p-3">
              <div className="flex items-start gap-2 mb-2">
                <span className="bg-indigo-100 text-indigo-700 text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shrink-0">{idx + 1}</span>
                <div className="flex-1">
                  <div className="text-sm font-medium text-slate-800">{q.text}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{q.type.replace(/_/g, " ")} · {q.points} pts</div>
                </div>
              </div>

              <div className="pl-8">
                {(q.type === "multiple_choice" || q.type === "true_false") && (
                  <div className="space-y-1.5">
                    {q.options.map((opt, oIdx) => (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => handleResponse(q.id, oIdx)}
                        className={`w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition ${responses[q.id] === oIdx ? "bg-indigo-100 border-indigo-400 text-indigo-800" : "bg-white border-slate-200 hover:border-slate-300"}`}
                      >
                        <div className={`w-4 h-4 rounded-full border-2 shrink-0 ${responses[q.id] === oIdx ? "bg-indigo-500 border-indigo-500" : "border-slate-300"}`} />
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
                {q.type === "short_answer" && (
                  <Input
                    value={responses[q.id] || ""}
                    onChange={(e) => handleResponse(q.id, e.target.value)}
                    placeholder="Type your answer..."
                  />
                )}
                {q.type === "essay" && (
                  <Textarea
                    value={responses[q.id] || ""}
                    onChange={(e) => handleResponse(q.id, e.target.value)}
                    placeholder="Write your detailed response..."
                    rows={4}
                  />
                )}
                {q.type === "rating" && (
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => handleResponse(q.id, star)}
                        className="transition hover:scale-110"
                      >
                        <Star
                          size={28}
                          className={(responses[q.id] || 0) >= star ? "fill-amber-400 text-amber-400" : "text-slate-300"}
                        />
                      </button>
                    ))}
                    <span className="text-sm text-slate-500 ml-2">{responses[q.id] ? `${responses[q.id]}/5` : "Select rating"}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button disabled={!allAnswered || submitting} onClick={handleSubmit} className="bg-emerald-600 hover:bg-emerald-700">
            {submitting ? "Submitting..." : "Submit Assessment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AssessmentResultBadge({ assessment }) {
  const passed = assessment.result === "passed";
  return (
    <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${passed ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"}`}>
      {passed ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
      {passed ? "Passed" : "Failed"} · {assessment.percentage || (assessment.max_score ? Math.round((assessment.score / assessment.max_score) * 100) : 0)}%
    </div>
  );
}