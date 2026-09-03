import React, { useState } from "react";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, defaultScorecardStructure } from "@/lib/qms";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ArrowLeft, FileText, FileSpreadsheet, File as FilePdf, AlertTriangle, Users, UserCog, Scale, Check } from "lucide-react";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "—");

export default function CalibrationDetail({ session, evals, onBack, onConduct, onRefresh }) {
  const { profile } = useProfile();
  const [tab, setTab] = useState("coach");
  const structure = defaultScorecardStructure();
  const sessionEvals = evals.filter((e) => e.session_id === session.id);
  const coachEval = sessionEvals.find((e) => e.role === "team_leader" || e.role === "quality_coach");
  const expertEval = sessionEvals.find((e) => e.role === "expert");

  const allAttributes = (structure.sections || []).flatMap((s) => s.attributes || []);
  const coachResp = coachEval?.responses || [];
  const expertResp = expertEval?.responses || [];

  const matching = allAttributes.filter((a) => {
    const c = coachResp.find((r) => r.attribute_id === a.id)?.value;
    const e = expertResp.find((r) => r.attribute_id === a.id)?.value;
    return c && e && c === e;
  }).length;
  const differing = allAttributes.filter((a) => {
    const c = coachResp.find((r) => r.attribute_id === a.id)?.value;
    const e = expertResp.find((r) => r.attribute_id === a.id)?.value;
    return c && e && c !== e;
  }).length;
  const agreement = allAttributes.length ? Math.round((matching / allAttributes.length) * 100) : 0;
  const bothDone = coachEval?.status === "submitted" && expertEval?.status === "submitted";
  const calibrated = session.calibration_result === "calibrated";

  const exportData = (type) => {
    const headers = ["Attribute", "Type", "Coach Answer", "Expert Answer", "Match"];
    const rows = allAttributes.map((a) => {
      const c = coachResp.find((r) => r.attribute_id === a.id)?.value || "N/A";
      const e = expertResp.find((r) => r.attribute_id === a.id)?.value || "N/A";
      const sec = (structure.sections || []).find((s) => (s.attributes || []).some((x) => x.id === a.id));
      const type = sec?.critical ? "Critical" : "Non-Critical";
      return [a.name, type, c, e, c === e ? "Yes" : "No"];
    });
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `calibration-${session.case_id}.${type === "excel" ? "csv" : type}`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Calibration: {session.case_id}</h1>
          <p className="text-sm text-slate-500">{fmtDate(session.calibration_date || session.created_date)} · {session.project_name || ""}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => exportData("csv")}><FileText size={16} className="mr-1" /> CSV</Button>
          <Button variant="outline" onClick={() => exportData("excel")}><FileSpreadsheet size={16} className="mr-1" /> Excel</Button>
          <Button variant="outline" onClick={() => window.print()}><FilePdf size={16} className="mr-1" /> PDF</Button>
          <Button variant="outline" onClick={onBack}><ArrowLeft size={16} className="mr-1" /> Back</Button>
        </div>
      </div>

      {!bothDone && (
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 text-amber-800 text-sm">
          <AlertTriangle size={16} className="text-amber-500" />
          Not yet calibrated — complete both evaluations
        </div>
      )}
      {bothDone && (
        <div className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm ${calibrated ? "bg-emerald-50 border border-emerald-200 text-emerald-800" : "bg-rose-50 border border-rose-200 text-rose-800"}`}>
          <Check size={16} /> {calibrated ? "Calibrated" : "Not calibrated"} — {differing} attribute difference(s)
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="coach"><Users size={14} className="mr-1" /> Coach Evaluation</TabsTrigger>
          <TabsTrigger value="expert"><UserCog size={14} className="mr-1" /> Expert Evaluation</TabsTrigger>
          <TabsTrigger value="report"><Scale size={14} className="mr-1" /> Comparison & Report</TabsTrigger>
        </TabsList>

        <TabsContent value="coach" className="space-y-3">
          <EvalPanel label="Coach" evalRec={coachEval} session={session} profile={profile} onConduct={onConduct} />
        </TabsContent>
        <TabsContent value="expert" className="space-y-3">
          <EvalPanel label="Expert" evalRec={expertEval} session={session} profile={profile} onConduct={onConduct} />
        </TabsContent>

        <TabsContent value="report" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MetricCard label="Coach Score" value={coachEval?.status === "submitted" ? coachEval.overall_score : "—"} accent="teal" />
            <MetricCard label="Expert Score" value={expertEval?.status === "submitted" ? expertEval.overall_score : "—"} accent="teal" />
            <MetricCard label="Agreement %" value={bothDone ? `${agreement}%` : "—"} accent="teal" />
            <MetricCard label="Status" value={bothDone ? (calibrated ? "Calibrated" : "Not Calibrated") : "Pending"} accent={calibrated ? "emerald" : "amber"} />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                    <th className="py-3 px-4">Attribute</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Coach Answer</th>
                    <th className="py-3 px-4">Expert Answer</th>
                    <th className="py-3 px-4">Match</th>
                  </tr>
                </thead>
                <tbody>
                  {allAttributes.map((a) => {
                    const c = coachResp.find((r) => r.attribute_id === a.id)?.value;
                    const e = expertResp.find((r) => r.attribute_id === a.id)?.value;
                    const sec = (structure.sections || []).find((s) => (s.attributes || []).some((x) => x.id === a.id));
                    const type = sec?.critical ? "Critical" : "Non-Critical";
                    const match = c && e && c === e;
                    return (
                      <tr key={a.id} className="border-b border-slate-100">
                        <td className="py-2.5 px-4 text-slate-800">{a.name}</td>
                        <td className="py-2.5 px-4"><span className={`text-xs px-2 py-0.5 rounded-full ${type === "Critical" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{type}</span></td>
                        <td className="py-2.5 px-4 text-slate-600">{c ? c.toUpperCase() : "N/A"}</td>
                        <td className="py-2.5 px-4 text-slate-600">{e ? e.toUpperCase() : "N/A"}</td>
                        <td className="py-2.5 px-4">{match ? <Check size={16} className="text-emerald-600" /> : <span className="text-slate-300">—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <h3 className="font-semibold text-slate-800 mb-3">Calibration Report</h3>
            <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
              <ReportRow label="Coach Name" value={session.coach_team_leader_name || "—"} />
              <ReportRow label="Expert Name" value={session.expert_name || "—"} />
              <ReportRow label="Calibration Date" value={fmtDate(session.calibration_date || session.created_date)} />
              <ReportRow label="Project" value={session.project_name || "—"} />
              <ReportRow label="Transaction ID" value={session.case_id} />
              <ReportRow label="Overall Agreement" value={bothDone ? `${agreement}%` : "—"} />
              <ReportRow label="Different Attributes" value={bothDone ? differing : "—"} />
              <ReportRow label="Matching Attributes" value={bothDone ? matching : "—"} />
              <ReportRow label="Calibration Status" value={bothDone ? (calibrated ? "Calibrated" : "Not Calibrated") : "Pending"} />
              <ReportRow label="Final Decision" value={bothDone ? (calibrated ? "Calibrated" : "Not Calibrated") : "—"} />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EvalPanel({ label, evalRec, session, profile, onConduct }) {
  if (!evalRec) return <div className="text-center text-slate-400 py-8">No {label.toLowerCase()} evaluation assigned.</div>;
  const mine = evalRec.participant_id === profile.user_id;
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-semibold text-slate-800">{evalRec.participant_name}</div>
          <div className="text-xs text-slate-500">{label} · {evalRec.status === "submitted" ? `Score: ${evalRec.overall_score}%` : "Pending"}</div>
        </div>
        {hasPermission(profile, "Conduct Calibration") && evalRec.status !== "submitted" && mine && (
          <Button size="sm" className="bg-teal-600 hover:bg-teal-700" onClick={() => onConduct(evalRec)}>Evaluate</Button>
        )}
      </div>
    </div>
  );
}

function MetricCard({ label, value, accent }) {
  const color = accent === "emerald" ? "text-emerald-600" : accent === "amber" ? "text-amber-600" : accent === "teal" ? "text-teal-600" : "text-slate-900";
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="text-xs text-slate-500 uppercase">{label}</div>
      <div className={`text-2xl font-semibold mt-1 ${color}`}>{value}</div>
    </div>
  );
}

function ReportRow({ label, value }) {
  return (
    <div className="flex justify-between border-b border-slate-100 py-1.5">
      <span className="text-slate-500 uppercase text-xs">{label}</span>
      <span className="text-slate-800 font-medium">{value}</span>
    </div>
  );
}