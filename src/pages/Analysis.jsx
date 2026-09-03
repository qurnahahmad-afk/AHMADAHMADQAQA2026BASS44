import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission } from "@/lib/qms";
import { FileSpreadsheet, FileJson, FileText, Stethoscope, MessageSquare, Wand2, BarChart3, Sliders, GraduationCap, Scale, LineChart, LayoutDashboard, FileBarChart } from "lucide-react";
import AnalysisFilters from "@/components/analysis/AnalysisFilters";
import AttributeFilter from "@/components/analysis/AttributeFilter";
import AnalysisResults from "@/components/analysis/AnalysisResults";
import { computePareto, computeErrorByCategory, extractKeywords, computeTrend, computeExamStats, computeDmaic } from "@/lib/analysisEngine";
import { resilientAll, usePolledData } from "@/lib/dataLoading";

const TABS = [
  { id: "root_cause", label: "Root Cause Analysis", icon: Stethoscope },
  { id: "comment_keywords", label: "Comment Keywords", icon: MessageSquare },
  { id: "custom", label: "Custom Analysis", icon: BarChart3 },
  { id: "suggested", label: "Suggested Analyses", icon: Wand2 },
];

const ANALYSIS_TYPES = [
  { id: "common_keywords", label: "Common Keywords" },
  { id: "trending_problems", label: "Trending Problems" },
  { id: "root_cause_analysis", label: "Root Cause Analysis" },
  { id: "most_frequent_mistakes", label: "Most Frequent Mistakes" },
];

const DATA_SOURCES = [
  { id: "eval_details", label: "Evaluations Details", icon: Sliders },
  { id: "eval_attributes", label: "Attributes of Evaluation", icon: Sliders },
  { id: "coaching", label: "Coaching", icon: GraduationCap },
  { id: "calibration", label: "Calibration", icon: Scale },
  { id: "agent_performance", label: "Agent Performance", icon: LineChart },
  { id: "dashboards", label: "Dashboards", icon: LayoutDashboard },
  { id: "reports", label: "Reports", icon: FileBarChart },
];

const DEFAULT_FILTERS = { project_id: "", lob_id: "", task_type: "", date_filter: "all", date_value: "" };

export default function Analysis() {
  const { profile } = useProfile();
  const [evaluations, setEvaluations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [coaching, setCoaching] = useState([]);
  const [calibration, setCalibration] = useState([]);
  const [examAttempts, setExamAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sources, setSources] = useState({ eval_details: true, eval_attributes: true, coaching: true, calibration: true, agent_performance: false, dashboards: false, reports: false });
  const [activeTab, setActiveTab] = useState("root_cause");
  const [analysisType, setAnalysisType] = useState("most_frequent_mistakes");
  const [selectedAttrs, setSelectedAttrs] = useState([]);
  const [suggested, setSuggested] = useState("");
  const [generating, setGenerating] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [e, p, l, c, cal, ex] = await resilientAll([
        base44.entities.Evaluation.filter({ status: "completed" }, "-created_date", 500),
        base44.entities.Project.list(),
        base44.entities.LOB.list(),
        base44.entities.Coaching.list("-created_date", 200),
        base44.entities.CalibrationSession.list("-created_date", 200),
        base44.entities.ExamAttempt.list("-created_date", 500),
      ]);
      setEvaluations(e || []);
      setProjects((p || []).filter((x) => x.status !== "archived"));
      setLobs(l || []);
      setCoaching(c || []);
      setCalibration(cal || []);
      setExamAttempts(ex || []);
    } finally {
      setLoading(false);
    }
  };
  usePolledData(load);

  const taskTypes = useMemo(() => {
    const set = new Set();
    evaluations.forEach((e) => { if (e.transaction_type_name) set.add(e.transaction_type_name); });
    return [...set].sort();
  }, [evaluations]);

  const filteredEvals = useMemo(() => {
    return evaluations.filter((e) => {
      if (filters.project_id && e.project_id !== filters.project_id) return false;
      if (filters.lob_id && e.lob_id !== filters.lob_id) return false;
      if (filters.task_type && e.transaction_type_name !== filters.task_type) return false;
      if (filters.date_filter !== "all" && filters.date_value) {
        const ref = new Date(filters.date_value);
        const evDate = e.start_time ? new Date(e.start_time) : null;
        if (!evDate) return false;
        const dayMs = 86400000;
        if (filters.date_filter === "day") return evDate.toDateString() === ref.toDateString();
        if (filters.date_filter === "week") return Math.abs(evDate - ref) < 7 * dayMs && evDate <= new Date(ref.getTime() + dayMs);
        if (filters.date_filter === "month") return evDate.getMonth() === ref.getMonth() && evDate.getFullYear() === ref.getFullYear();
        if (filters.date_filter === "quarter") { const q = Math.floor(ref.getMonth() / 3); return Math.floor(evDate.getMonth() / 3) === q && evDate.getFullYear() === ref.getFullYear(); }
        if (filters.date_filter === "year") return evDate.getFullYear() === ref.getFullYear();
      }
      return true;
    });
  }, [evaluations, filters]);

  const pareto = useMemo(() => computePareto(filteredEvals, selectedAttrs), [filteredEvals, selectedAttrs]);
  const cats = useMemo(() => computeErrorByCategory(filteredEvals), [filteredEvals]);
  const keywords = useMemo(() => extractKeywords(filteredEvals), [filteredEvals]);
  const trend = useMemo(() => computeTrend(filteredEvals), [filteredEvals]);
  const examStats = useMemo(() => computeExamStats(examAttempts), [examAttempts]);
  const dmaic = useMemo(
    () => computeDmaic(filteredEvals, examAttempts, pareto, cats, {
      coaching: sources.coaching ? coaching.length : 0,
      calibration: sources.calibration ? calibration.length : 0,
    }),
    [filteredEvals, examAttempts, pareto, cats, sources, coaching, calibration]
  );

  const generateSuggested = async () => {
    setGenerating(true);
    try {
      const ctx = {
        total_evaluations: filteredEvals.length,
        fail_rate: filteredEvals.length ? Math.round(filteredEvals.filter((e) => e.final_result === "failed").length / filteredEvals.length * 1000) / 10 : 0,
        top_pareto_causes: pareto.rows.slice(0, 5).map((r) => ({ attribute: r.name, errors: r.count, cumulative_pct: r.cumulative })),
        error_categories: cats,
        top_keywords: keywords.slice(0, 10),
        exam_pass_rate: examStats.passRate,
        exam_avg_score: examStats.avgPct,
      };
      const prompt = `You are a Quality Management analyst for a contact center. Based on the data below, suggest 4-6 specific analyses the team should run next, with a one-line rationale for each. Be concrete and reference the actual numbers. Output as a numbered list.

Data:
${JSON.stringify(ctx, null, 2)}`;
      const res = await base44.integrations.Core.InvokeLLM({ prompt });
      setSuggested(typeof res === "string" ? res : JSON.stringify(res, null, 2));
    } catch (e) {
      setSuggested("AI suggestions unavailable: " + e.message);
    } finally {
      setGenerating(false);
    }
  };

  const exportData = (format) => {
    const rows = pareto.rows.map((r) => ({ attribute: r.name, section: r.section, critical: r.critical, errors: r.count, cumulative_pct: r.cumulative }));
    if (format === "json") {
      const blob = new Blob([JSON.stringify({ pareto: rows, categories: cats, keywords, examStats, dmaic }, null, 2)], { type: "application/json" });
      download(blob, "analysis.json");
    } else {
      const header = "Attribute,Section,Critical,Errors,Cumulative %\n";
      const body = rows.map((r) => [r.attribute, r.section, r.critical, r.errors, r.cumulative].join(",")).join("\n");
      const blob = new Blob([header + body], { type: format === "excel" ? "application/vnd.ms-excel" : "text/csv" });
      download(blob, format === "excel" ? "analysis.xls" : "analysis.csv");
    }
  };
  const download = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  };

  if (!hasPermission(profile, "View Reports")) {
    return <div className="text-center text-slate-400 py-20">You do not have permission to view Analysis.</div>;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Analysis</h1>
          <p className="text-sm text-slate-500">{filteredEvals.length} evaluations analyzed</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => exportData("csv")} className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"><FileText size={14} /> CSV</button>
          <button onClick={() => exportData("excel")} className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"><FileSpreadsheet size={14} /> Excel</button>
          <button onClick={() => exportData("json")} className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"><FileJson size={14} /> JSON</button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-slate-200 border-t-teal-600 rounded-full animate-spin" /></div>
      ) : (
        <>
          <AnalysisFilters filters={filters} setFilters={setFilters} projects={projects} lobs={lobs} taskTypes={taskTypes} onClear={() => setFilters(DEFAULT_FILTERS)} />

          {/* Analyze Data From */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-800 mb-3">Analyze Data From</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {DATA_SOURCES.map((d) => {
                const Icon = d.icon;
                const on = sources[d.id];
                return (
                  <button key={d.id} onClick={() => setSources((s) => ({ ...s, [d.id]: !s[d.id] }))} className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-center transition-colors ${on ? "border-teal-600 bg-teal-50 text-teal-800" : "border-slate-200 text-slate-500 hover:bg-slate-50"}`}>
                    <Icon size={18} />
                    <span className="text-[11px] font-medium leading-tight">{d.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-slate-200">
            <div className="flex gap-1 overflow-x-auto">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button key={t.id} onClick={() => setActiveTab(t.id)} className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap ${active ? "border-teal-600 text-teal-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
                    <Icon size={16} /> {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Info box for root cause */}
          {activeTab === "root_cause" && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 leading-relaxed">
              Root causes are automatically identified by analyzing evaluation checklist failures, QA comments, coaching feedback, customer verbatim, call summaries, and core issue fields. The analysis groups errors by category and identifies the most frequent causes to help you find the best corrective actions.
            </div>
          )}

          {/* Analysis Type selection */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-800 mb-3">Analysis Type</h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {ANALYSIS_TYPES.map((t) => {
                const active = analysisType === t.id;
                return (
                  <button key={t.id} onClick={() => setAnalysisType(t.id)} className={`px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors ${active ? "border-teal-600 bg-teal-50 text-teal-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {(activeTab === "root_cause" || activeTab === "custom") && <AttributeFilter selected={selectedAttrs} setSelected={setSelectedAttrs} />}

          <AnalysisResults
            activeTab={activeTab}
            analysisType={analysisType}
            pareto={pareto}
            dmaic={dmaic}
            keywords={keywords}
            trend={trend}
            cats={cats}
            examStats={examStats}
            suggested={suggested}
            onGenerateSuggested={generateSuggested}
            generating={generating}
          />
        </>
      )}
    </div>
  );
}