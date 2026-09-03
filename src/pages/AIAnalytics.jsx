import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission } from "@/lib/qms";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sparkles, Send } from "lucide-react";
import { resilientAll, usePolledData } from "@/lib/dataLoading";

export default function AIAnalytics() {
  const { profile } = useProfile();
  const [evals, setEvals] = useState([]);
  const [coaching, setCoaching] = useState([]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [e, c] = await resilientAll([
      base44.entities.Evaluation.filter({ status: "completed" }),
      base44.entities.Coaching.list("-created_date", 200),
    ]);
    setEvals(e || []); setCoaching(c || []);
  };
  usePolledData(load);

  if (!hasPermission(profile, "View AI Analytics")) {
    return <div className="text-center text-slate-400 py-20">You do not have permission to view AI Analytics.</div>;
  }

  const ask = async () => {
    if (!question.trim()) return;
    setLoading(true);
    const dataContext = {
      total_evaluations: evals.length,
      failed: evals.filter((e) => e.final_result === "failed").length,
      avg_overall: evals.length ? Math.round(evals.reduce((s, e) => s + (e.overall_score || 0), 0) / evals.length * 10) / 10 : 0,
      customer_critical_failures: evals.filter((e) => e.has_customer_critical).length,
      business_critical_failures: evals.filter((e) => e.has_business_critical).length,
      compliance_failures: evals.filter((e) => e.has_compliance_error).length,
      coaching_count: coaching.length,
      pending_coaching: coaching.filter((c) => c.status === "pending").length,
      by_project: evals.reduce((acc, e) => { acc[e.project_name] = (acc[e.project_name] || 0) + 1; return acc; }, {}),
      by_agent: evals.reduce((acc, e) => { acc[e.agent_name] = (acc[e.agent_name] || { count: 0, failed: 0 }); acc[e.agent_name].count++; if (e.final_result === "failed") acc[e.agent_name].failed++; return acc; }, {}),
    };
    const prompt = `You are a Quality Management AI analyst for a contact center. Answer the user's question using ONLY the data provided. If data is insufficient, state "Insufficient data to determine a reliable conclusion." Always cite evidence (counts, date ranges).

Available data (JSON):
${JSON.stringify(dataContext, null, 2)}

User question: ${question}

Provide a structured, evidence-based answer. Distinguish between observed facts, potential root causes, and recommendations. Do not invent data.`;
    try {
      const res = await base44.integrations.Core.InvokeLLM({ prompt });
      setAnswer(typeof res === "string" ? res : JSON.stringify(res, null, 2));
    } catch (e) {
      setAnswer("AI analysis is currently unavailable. Error: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    "What are the top quality issues?",
    "What are the most common Customer Critical errors?",
    "Which agents have repeated failures?",
    "What are the main root causes of failures?",
    "What actions should we prioritize to improve quality?",
  ];

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2"><Sparkles className="text-indigo-600" /> AI Quality Analytics</h1>
        <p className="text-sm text-slate-500">Ask questions about your quality data. Answers are evidence-based and grounded in real records.</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
        <Textarea value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask a question about your quality data..." rows={3} />
        <div className="flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button key={s} onClick={() => setQuestion(s)} className="text-xs px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100">{s}</button>
          ))}
        </div>
        <Button onClick={ask} disabled={loading || !question.trim()}>
          {loading ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" /> Analyzing...</> : <><Send size={16} className="mr-1" /> Analyze</>}
        </Button>
      </div>

      {answer && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="font-semibold text-slate-800 mb-2 flex items-center gap-2"><Sparkles size={16} className="text-indigo-600" /> AI Analysis</h3>
          <div className="prose prose-sm max-w-none text-slate-700 whitespace-pre-wrap">{answer}</div>
          <div className="mt-3 text-xs text-slate-400">Based on {evals.length} evaluations and {coaching.length} coaching records.</div>
        </div>
      )}
    </div>
  );
}