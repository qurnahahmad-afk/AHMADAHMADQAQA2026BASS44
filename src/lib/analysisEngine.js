import { defaultScorecardStructure } from "./qms";

// Attribute catalog from the default Malomatia scorecard
export const SCORECARD_ATTRIBUTES = (() => {
  const s = defaultScorecardStructure();
  return s.sections.flatMap((sec) =>
    (sec.attributes || []).map((a) => ({
      id: a.id,
      name: a.name,
      section: sec.name,
      critical: a.critical,
    }))
  );
})();

const STOPWORDS = new Set([
  "the","a","an","and","or","but","to","of","in","on","for","is","was","are","were","be","been","being",
  "this","that","with","as","at","by","from","it","its","if","not","yes","no","customer","agent","call",
  "issue","please","would","should","could","will","can","do","did","does","have","has","had","they","them",
  "their","there","here","when","where","what","who","how","why","which","you","your","our","we","us","me","my",
  "his","her","so","than","then","also","just","very","more","most","some","any","all","each","every","other",
  "such","only","own","same","too","about","into","over","under","again","once","because","until","while",
  "during","before","after","above","below","out","off","am","being","said","told","asked","one","two","get","got",
  "make","made","going","want","need","like","well","okay","ok","thank","thanks","hi","hello","hey","guys",
]);

// Pareto: error frequency per attribute, sorted desc with cumulative %
export function computePareto(evaluations, selectedAttrIds) {
  const counts = {};
  SCORECARD_ATTRIBUTES.forEach((a) => { counts[a.id] = 0; });
  const filterIds = selectedAttrIds && selectedAttrIds.length > 0
    ? selectedAttrIds
    : SCORECARD_ATTRIBUTES.map((a) => a.id);
  (evaluations || []).forEach((ev) => {
    (ev.responses || []).forEach((r) => {
      if (r.value === "no" && filterIds.includes(r.attribute_id)) {
        counts[r.attribute_id] = (counts[r.attribute_id] || 0) + 1;
      }
    });
  });
  const rows = SCORECARD_ATTRIBUTES
    .map((a) => ({ id: a.id, name: a.name, section: a.section, critical: a.critical, count: counts[a.id] || 0 }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
  const total = rows.reduce((s, r) => s + r.count, 0);
  let cum = 0;
  rows.forEach((r) => {
    cum += r.count;
    r.cumulative = total > 0 ? Math.round((cum / total) * 1000) / 10 : 0;
  });
  return { rows, totalErrors: total };
}

// Error counts grouped by critical category
export function computeErrorByCategory(evaluations) {
  const cats = { customer_critical: 0, business_critical: 0, compliance: 0, non_critical: 0 };
  (evaluations || []).forEach((ev) => {
    (ev.responses || []).forEach((r) => {
      if (r.value === "no") {
        const attr = SCORECARD_ATTRIBUTES.find((a) => a.id === r.attribute_id);
        const key = attr ? attr.critical : "non_critical";
        if (cats[key] !== undefined) cats[key]++;
        else cats.non_critical++;
      }
    });
  });
  return cats;
}

// Keyword frequency from evaluation notes + feedback metadata
export function extractKeywords(evaluations) {
  const freq = {};
  (evaluations || []).forEach((ev) => {
    const texts = [];
    (ev.notes || []).forEach((n) => {
      if (typeof n === "string") texts.push(n);
      else if (n && n.text) texts.push(n.text);
      else if (n && n.content) texts.push(n.content);
    });
    const md = ev.metadata || {};
    ["comment", "call_summary", "feedback_to_agent", "customer_verbatim_voc"].forEach((k) => {
      if (md[k]) texts.push(md[k]);
    });
    texts.forEach((t) => {
      (String(t).toLowerCase().match(/[a-z]{3,}/g) || []).forEach((w) => {
        if (!STOPWORDS.has(w)) freq[w] = (freq[w] || 0) + 1;
      });
    });
  });
  return Object.entries(freq)
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 25);
}

// Errors + evaluations grouped by date for trend analysis
export function computeTrend(evaluations) {
  const byDate = {};
  (evaluations || []).forEach((ev) => {
    const d = ev.start_time ? new Date(ev.start_time).toISOString().slice(0, 10) : null;
    if (!d) return;
    if (!byDate[d]) byDate[d] = { date: d, errors: 0, evals: 0 };
    byDate[d].evals++;
    (ev.responses || []).forEach((r) => {
      if (r.value === "no") byDate[d].errors++;
    });
  });
  return Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
}

// Monthly exam statistics from ExamAttempt records
export function computeExamStats(examAttempts) {
  const list = examAttempts || [];
  const submitted = list.filter((a) => a.status === "submitted" || a.status === "passed" || a.status === "failed");
  const passed = submitted.filter((a) => a.result === "passed").length;
  const avgPct = submitted.length
    ? Math.round((submitted.reduce((s, a) => s + (a.percentage || 0), 0) / submitted.length) * 10) / 10
    : 0;
  const byResult = { passed: 0, failed: 0, in_progress: 0 };
  list.forEach((a) => { byResult[a.result] = (byResult[a.result] || 0) + 1; });
  return {
    total: list.length,
    submitted: submitted.length,
    passed,
    passRate: submitted.length ? Math.round((passed / submitted.length) * 1000) / 10 : 0,
    avgPct,
    byResult,
  };
}

// DMAIC framework synthesis from all data sources
export function computeDmaic(evaluations, examAttempts, pareto, cats, extras) {
  const total = (evaluations || []).length;
  const failed = (evaluations || []).filter((e) => e.final_result === "failed").length;
  const failRate = total ? Math.round((failed / total) * 1000) / 10 : 0;
  const exam = computeExamStats(examAttempts);
  const topCauses = pareto.rows.slice(0, 3).map((r) => `${r.name} (${r.count})`);

  const define = `${failed} of ${total} evaluations failed (${failRate}% fail rate). Error distribution — Customer Critical: ${cats.customer_critical}, Business Critical: ${cats.business_critical}, Compliance: ${cats.compliance}, Non-Critical: ${cats.non_critical}.` + (extras.coaching ? ` ${extras.coaching} coaching sessions linked.` : "") + (extras.calibration ? ` ${extras.calibration} calibration sessions conducted.` : "");

  const measure = `Total evaluations: ${total}. Fail rate: ${failRate}%. Total attribute errors: ${pareto.totalErrors}. Monthly exams — attempts: ${exam.total}, submitted: ${exam.submitted}, pass rate: ${exam.passRate}%, avg score: ${exam.avgPct}%.`;

  const analyze = topCauses.length
    ? `Pareto analysis identifies the vital few: ${topCauses.join("; ")}. These causes account for the majority of quality failures and should be the primary focus of corrective action.`
    : "Insufficient error data to identify dominant root causes. Collect more evaluation records to enable reliable analysis.";

  const improve = topCauses.length
    ? `Prioritize targeted coaching on the top causes: ${topCauses.map((c) => c.split(" (")[0]).join(", ")}. Address the highest-frequency attribute first, design focused training on the associated skill gap, and re-evaluate affected agents within one coaching cycle.`
    : "Collect more evaluation data to identify and prioritize improvement actions.";

  const control = "Monitor the Pareto distribution and fail rate weekly. Track attribute error counts as control metrics, trigger the repeated-failure workflow for agents with recurring errors, and re-run this analysis after each coaching cycle to verify improvement.";

  return { define, measure, analyze, improve, control };
}