import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Trash2, GripVertical, Save, Send } from "lucide-react";

const QUESTION_TYPES = [
  { value: "multiple_choice", label: "Multiple Choice" },
  { value: "true_false", label: "True / False" },
  { value: "short_answer", label: "Short Answer" },
  { value: "essay", label: "Essay" },
  { value: "rating", label: "Rating (1-5)" },
];

let qIdCounter = 0;

export default function AssessmentBuilder({ agentName, onSave, onCancel }) {
  const [title, setTitle] = useState(`Assessment for ${agentName}`);
  const [passingScore, setPassingScore] = useState(80);
  const [questions, setQuestions] = useState([
    { id: ++qIdCounter, type: "multiple_choice", text: "", options: ["", "", "", ""], correct_answer: 0, points: 10 },
  ]);

  const addQuestion = () => {
    setQuestions([...questions, { id: ++qIdCounter, type: "multiple_choice", text: "", options: ["", ""], correct_answer: 0, points: 10 }]);
  };

  const removeQuestion = (id) => {
    setQuestions(questions.filter((q) => q.id !== id));
  };

  const updateQuestion = (id, field, value) => {
    setQuestions(questions.map((q) => (q.id === id ? { ...q, [field]: value } : q)));
  };

  const updateOption = (qId, optIdx, value) => {
    setQuestions(questions.map((q) => (q.id === qId ? { ...q, options: q.options.map((o, i) => (i === optIdx ? value : o)) } : q)));
  };

  const addOption = (qId) => {
    setQuestions(questions.map((q) => (q.id === qId ? { ...q, options: [...q.options, ""] } : q)));
  };

  const removeOption = (qId, optIdx) => {
    setQuestions(questions.map((q) => (q.id === qId ? { ...q, options: q.options.filter((_, i) => i !== optIdx), correct_answer: q.correct_answer >= optIdx ? Math.max(0, q.correct_answer - 1) : q.correct_answer } : q)));
  };

  const handleTypeChange = (qId, newType) => {
    setQuestions(questions.map((q) => {
      if (q.id !== qId) return q;
      if (newType === "true_false") return { ...q, type: newType, options: ["True", "False"], correct_answer: 0, points: q.points };
      if (newType === "multiple_choice") return { ...q, type: newType, options: ["", ""], correct_answer: 0 };
      if (newType === "rating") return { ...q, type: newType, options: [], correct_answer: null };
      return { ...q, type: newType, options: [], correct_answer: null };
    }));
  };

  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  const handleSave = (sendToAgent) => {
    const cleanQuestions = questions.map((q, idx) => ({
      ...q,
      id: `q${idx + 1}`,
      text: q.text.trim(),
      options: q.type === "multiple_choice" ? q.options.filter((o) => o.trim()) : q.type === "true_false" ? ["True", "False"] : [],
      points: Number(q.points) || 0,
    }));
    onSave({
      title: title.trim(),
      passing_score: Number(passingScore) || 80,
      questions: cleanQuestions,
      max_score: cleanQuestions.reduce((s, q) => s + (Number(q.points) || 0), 0),
      sendToAgent,
    });
  };

  const canSave = title.trim() && questions.every((q) => q.text.trim()) && questions.length > 0;

  return (
    <Dialog open onOpenChange={onCancel}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Assessment Form</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Assessment Title *</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Assessment title" />
            </div>
            <div>
              <Label>Passing Score (%) *</Label>
              <Input type="number" min="0" max="100" value={passingScore} onChange={(e) => setPassingScore(e.target.value)} />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-slate-700">Questions ({questions.length}) · Total: {totalPoints} pts</div>
            <Button size="sm" variant="outline" onClick={addQuestion}><Plus size={14} className="mr-1" /> Add Question</Button>
          </div>

          <div className="space-y-3">
            {questions.map((q, qIdx) => (
              <div key={q.id} className="bg-slate-50 rounded-lg border border-slate-200 p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <div className="text-slate-300 mt-2"><GripVertical size={16} /></div>
                  <div className="flex-1 space-y-2">
                    <div className="flex gap-2">
                      <Select value={q.type} onValueChange={(v) => handleTypeChange(q.id, v)}>
                        <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {QUESTION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <Input type="number" min="1" value={q.points} onChange={(e) => updateQuestion(q.id, "points", e.target.value)} className="w-24" placeholder="Points" />
                      <Button size="sm" variant="ghost" className="text-rose-500 hover:bg-rose-50" onClick={() => removeQuestion(q.id)}><Trash2 size={14} /></Button>
                    </div>
                    <Textarea value={q.text} onChange={(e) => updateQuestion(q.id, "text", e.target.value)} placeholder={`Question ${qIdx + 1} text...`} rows={2} />
                    {(q.type === "multiple_choice" || q.type === "true_false") && (
                      <div className="space-y-1.5 pl-2">
                        <div className="text-xs text-slate-500 font-medium">Options (select correct answer):</div>
                        {q.options.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => updateQuestion(q.id, "correct_answer", oIdx)}
                              className={`w-5 h-5 rounded-full border-2 shrink-0 ${q.correct_answer === oIdx ? "bg-emerald-500 border-emerald-500" : "border-slate-300"}`}
                            />
                            <Input
                              value={opt}
                              onChange={(e) => updateOption(q.id, oIdx, e.target.value)}
                              placeholder={`Option ${oIdx + 1}`}
                              disabled={q.type === "true_false"}
                              className="h-8"
                            />
                            {q.type === "multiple_choice" && q.options.length > 2 && (
                              <Button size="sm" variant="ghost" className="text-rose-400 hover:bg-rose-50 h-8 w-8 p-0" onClick={() => removeOption(q.id, oIdx)}><Trash2 size={12} /></Button>
                            )}
                          </div>
                        ))}
                        {q.type === "multiple_choice" && (
                          <Button size="sm" variant="ghost" className="text-indigo-600" onClick={() => addOption(q.id)}><Plus size={12} className="mr-1" /> Add Option</Button>
                        )}
                      </div>
                    )}
                    {q.type === "short_answer" && (
                      <div className="text-xs text-slate-400 pl-2">Agent will type a short text answer.</div>
                    )}
                    {q.type === "essay" && (
                      <div className="text-xs text-slate-400 pl-2">Agent will write a detailed essay response.</div>
                    )}
                    {q.type === "rating" && (
                      <div className="text-xs text-slate-400 pl-2">Agent will rate on a scale of 1 to 5.</div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button variant="secondary" disabled={!canSave} onClick={() => handleSave(false)}><Save size={14} className="mr-1" /> Save Draft</Button>
          <Button disabled={!canSave} onClick={() => handleSave(true)} className="bg-indigo-600 hover:bg-indigo-700"><Send size={14} className="mr-1" /> Save & Send to Agent</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}