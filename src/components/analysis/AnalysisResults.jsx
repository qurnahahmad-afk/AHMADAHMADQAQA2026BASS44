import React from "react";
import ParetoChart from "./ParetoChart";
import DmaicPanel from "./DmaicPanel";
import KeywordChart from "./KeywordChart";
import TrendChart from "./TrendChart";

const CAT_LABELS = {
  customer_critical: { label: "Customer Critical", color: "bg-rose-50 text-rose-700 border-rose-200" },
  business_critical: { label: "Business Critical", color: "bg-amber-50 text-amber-700 border-amber-200" },
  compliance: { label: "Compliance", color: "bg-purple-50 text-purple-700 border-purple-200" },
  non_critical: { label: "Non-Critical (Softskills)", color: "bg-sky-50 text-sky-700 border-sky-200" },
};

function CategoryBreakdown({ cats }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {Object.entries(cats).map(([k, v]) => {
        const c = CAT_LABELS[k] || { label: k, color: "bg-slate-50 text-slate-700 border-slate-200" };
        return (
          <div key={k} className={`rounded-xl border p-4 ${c.color}`}>
            <div className="text-2xl font-bold">{v}</div>
            <div className="text-xs font-medium mt-0.5">{c.label} errors</div>
          </div>
        );
      })}
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <h3 className="font-semibold text-sm text-slate-800 mb-3">{title}</h3>
      {children}
    </div>
  );
}

export default function AnalysisResults({ activeTab, analysisType, pareto, dmaic, keywords, trend, cats, examStats, suggested, onGenerateSuggested, generating }) {
  if (activeTab === "suggested") {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm text-slate-800">Suggested Analyses (AI)</h3>
          <button onClick={onGenerateSuggested} disabled={generating} className="text-xs px-3 py-1.5 rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50">
            {generating ? "Generating…" : "Generate Suggestions"}
          </button>
        </div>
        {suggested ? (
          <div className="prose prose-sm max-w-none text-slate-700 whitespace-pre-wrap">{suggested}</div>
        ) : (
          <p className="text-sm text-slate-400">Click "Generate Suggestions" to let the AI propose analyses based on your evaluation, exam, and coaching data.</p>
        )}
      </div>
    );
  }

  if (activeTab === "comment_keywords") {
    return (
      <div className="space-y-4">
        <ChartCard title="Comment Keywords (from evaluation notes & feedback)">
          <KeywordChart keywords={keywords} />
        </ChartCard>
        {keywords.length > 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-800 mb-3">Top Keywords</h3>
            <div className="flex flex-wrap gap-2">
              {keywords.map((k) => (
                <span key={k.word} className="text-xs px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                  {k.word} <span className="font-semibold">{k.count}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // root_cause and custom tabs
  const chart = analysisType === "common_keywords"
    ? <ChartCard title="Common Keywords"><KeywordChart keywords={keywords} /></ChartCard>
    : analysisType === "trending_problems"
    ? <ChartCard title="Trending Problems (errors over time)"><TrendChart data={trend} /></ChartCard>
    : analysisType === "root_cause_analysis"
    ? <ChartCard title="Root Cause — Pareto of Attribute Errors"><ParetoChart data={pareto} /></ChartCard>
    : <ChartCard title="Most Frequent Mistakes — Pareto Analysis"><ParetoChart data={pareto} /></ChartCard>;

  return (
    <div className="space-y-4">
      {chart}
      <ChartCard title="DMAIC Analysis">
        <DmaicPanel dmaic={dmaic} />
      </ChartCard>
      <ChartCard title="Error Distribution by Category">
        <CategoryBreakdown cats={cats} />
      </ChartCard>
      <ChartCard title="Monthly Exam Statistics">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-xl font-bold text-slate-800">{examStats.total}</div>
            <div className="text-xs text-slate-500">Total attempts</div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-xl font-bold text-slate-800">{examStats.submitted}</div>
            <div className="text-xs text-slate-500">Submitted</div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-xl font-bold text-emerald-600">{examStats.passRate}%</div>
            <div className="text-xs text-slate-500">Pass rate</div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-xl font-bold text-indigo-600">{examStats.avgPct}%</div>
            <div className="text-xs text-slate-500">Avg score</div>
          </div>
        </div>
      </ChartCard>
    </div>
  );
}