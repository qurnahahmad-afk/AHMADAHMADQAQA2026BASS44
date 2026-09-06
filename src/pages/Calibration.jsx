import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useGlossary } from "@/lib/GlossaryContext";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, calculateScores, defaultScorecardStructure, logAudit } from "@/lib/qms";
import { resilientAll, usePolledData } from "@/lib/dataLoading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, FileText, FileSpreadsheet, File as FilePdf, Scale, CheckCircle2, XCircle, Link2, Send, Users, Clock } from "lucide-react";
import NewSessionModal from "@/components/calibration/NewSessionModal";
import CalibrationDetail from "@/components/calibration/CalibrationDetail";

export default function Calibration() {
  const { term } = useGlossary();
  const { profile } = useProfile();
  const [sessions, setSessions] = useState([]);
  const [evals, setEvals] = useState([]);
  const [projects, setProjects] = useState([]);
  const [transactionTypes, setTransactionTypes] = useState([]);
  const [teamLeaders, setTeamLeaders] = useState([]);
  const [versions, setVersions] = useState([]);
  const [modal, setModal] = useState(false);
  const [conduct, setConduct] = useState(null);
  const [selected, setSelected] = useState(null);
  const [createdSession, setCreatedSession] = useState(null);

  const [fProject, setFProject] = useState("");
  const [fDate, setFDate] = useState("");
  const [fCoach, setFCoach] = useState("");
  const [fTxn, setFTxn] = useState("");
  const [fType, setFType] = useState("");

  const load = async () => {
    const [s, e, p, tt, u, v] = await resilientAll([
      base44.entities.CalibrationSession.list("-created_date", 200),
      base44.entities.CalibrationEvaluation.list("-created_date", 500),
      base44.entities.Project.filter({ status: "active" }),
      base44.entities.TransactionType.filter({ status: "active" }),
      base44.entities.UserProfile.filter({ status: "active" }),
      base44.entities.EvaluationFormVersion.filter({ active: true }),
    ]);
    setSessions(s || []); setEvals(e || []); setProjects(p || []);
    setTransactionTypes(tt || []);
    setTeamLeaders((u || []).filter((x) => ["Operation Team Leader", "Supervisor", "Quality Coach"].includes(x.role)));
    setVersions(v || []);
  };
  const { loading } = usePolledData(load);

  const projectMap = Object.fromEntries(projects.map((p) => [p.id, p.name]));

  const createSession = async (data) => {
    const sess = await base44.entities.CalibrationSession.create({
      ...data,
      project_name: projectMap[data.project_id] || "",
      expert_id: profile.user_id,
      expert_name: profile.full_name,
      status: "open",
      calibration_result: "pending",
      tolerance: Number(data.tolerance || 2),
    });
    await base44.entities.CalibrationEvaluation.create({ session_id: sess.id, participant_id: profile.user_id, participant_name: profile.full_name, role: "expert", responses: [], status: "pending" });
    if (data.coach_team_leader_id) {
      await base44.entities.CalibrationEvaluation.create({ session_id: sess.id, participant_id: data.coach_team_leader_id, participant_name: data.coach_team_leader_name, role: "team_leader", responses: [], status: "pending" });
    }
    await logAudit({ action: "Calibration created", module: "Calibration", record_id: sess.id });
    setModal(false);
    // Fetch the created session's evaluations to show assigned participants
    const sessionEvals = await base44.entities.CalibrationEvaluation.filter({ session_id: sess.id });
    setCreatedSession({
      session: sess,
      participants: sessionEvals.map((e) => ({ name: e.participant_name, role: e.role, status: e.status })),
    });
    load();
  };

  const submitCalibEval = async (ce, responses, structure) => {
    const scores = calculateScores(responses, structure);
    await base44.entities.CalibrationEvaluation.update(ce.id, { responses, overall_score: scores.overall_score, status: "submitted", submitted_at: new Date().toISOString() });
    await logAudit({ action: "Calibration evaluation submitted", module: "Calibration", record_id: ce.session_id });
    const allEvals = await base44.entities.CalibrationEvaluation.filter({ session_id: ce.session_id });
    const sess = sessions.find((s) => s.id === ce.session_id);
    if (allEvals.every((x) => x.status === "submitted")) {
      const expert = allEvals.find((x) => x.role === "expert");
      const participants = allEvals.filter((x) => x.role !== "expert");
      let diffs = 0;
      participants.forEach((p) => {
        (expert.responses || []).forEach((er) => {
          const pr = (p.responses || []).find((x) => x.attribute_id === er.attribute_id);
          if (pr && pr.value !== er.value) diffs++;
        });
      });
      const result = diffs <= (sess?.tolerance || 2) ? "calibrated" : "not_calibrated";
      const summary = `${result === "calibrated" ? "CALIBRATED" : "NOT CALIBRATED"} — ${diffs} attribute difference(s).`;
      await base44.entities.CalibrationSession.update(ce.session_id, { status: "completed", calibration_result: result, summary });
      await logAudit({ action: "Calibration completed", module: "Calibration", record_id: ce.session_id, new_value: { result, diffs } });
    }
    setConduct(null);
    load();
  };

  const filtered = sessions.filter((s) => {
    if (fProject && s.project_id !== fProject) return false;
    if (fDate && new Date(s.calibration_date || s.created_date).toISOString().slice(0, 10) !== fDate) return false;
    if (fCoach && !(s.expert_name || "").toLowerCase().includes(fCoach.toLowerCase()) && !(s.coach_team_leader_name || "").toLowerCase().includes(fCoach.toLowerCase())) return false;
    if (fTxn && !(s.case_id || "").toLowerCase().includes(fTxn.toLowerCase())) return false;
    if (fType && s.transaction_type_id !== fType) return false;
    return true;
  });

  const exportData = (type) => {
    const headers = ["Transaction ID", "Project", "Expert", "Coach Team Leader", "Status", "Result", "Date"];
    const rows = filtered.map((s) => [s.case_id, s.project_name || projectMap[s.project_id], s.expert_name, s.coach_team_leader_name, s.status, s.calibration_result, s.calibration_date]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${(v || "").toString().replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `calibration.${type === "excel" ? "csv" : type}`; a.click();
    URL.revokeObjectURL(url);
  };

  if (selected) {
    return (
      <CalibrationDetail
        session={selected}
        evals={evals}
        onBack={() => { setSelected(null); load(); }}
        onConduct={(ce) => setConduct(ce)}
        onRefresh={load}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{term("CALIBRATION")}</h1>
          <p className="text-sm text-slate-500">{sessions.length} sessions</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => exportData("csv")}><FileText size={16} className="mr-1" /> CSV</Button>
          <Button variant="outline" onClick={() => exportData("excel")}><FileSpreadsheet size={16} className="mr-1" /> Excel</Button>
          <Button variant="outline" onClick={() => window.print()}><FilePdf size={16} className="mr-1" /> PDF</Button>
          {hasPermission(profile, "Create Calibration") && <Button className="bg-teal-600 hover:bg-teal-700" onClick={() => setModal(true)}><Plus size={16} className="mr-1" /> New Session</Button>}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 flex flex-wrap gap-2 items-end">
        <div>
          <Label className="text-xs text-slate-500">Project</Label>
          <Select value={fProject} onValueChange={setFProject}>
            <SelectTrigger className="h-9 w-40"><SelectValue placeholder="All Projects" /></SelectTrigger>
            <SelectContent>
              {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs text-slate-500">Date</Label>
          <Input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} className="h-9 w-40" />
        </div>
        <div>
          <Label className="text-xs text-slate-500">Coach</Label>
          <Input value={fCoach} onChange={(e) => setFCoach(e.target.value)} placeholder="Search..." className="h-9 w-40" />
        </div>
        <div>
          <Label className="text-xs text-slate-500">Transaction ID</Label>
          <Input value={fTxn} onChange={(e) => setFTxn(e.target.value)} placeholder="Search..." className="h-9 w-40" />
        </div>
        <div>
          <Label className="text-xs text-slate-500">Transaction Type</Label>
          <Select value={fType} onValueChange={setFType}>
            <SelectTrigger className="h-9 w-40"><SelectValue placeholder="All" /></SelectTrigger>
            <SelectContent>
              {transactionTypes.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm py-16 flex flex-col items-center text-center">
          <Link2 size={48} className="text-slate-300" />
          <h3 className="mt-3 font-semibold text-slate-700">No calibration sessions</h3>
          <p className="text-sm text-slate-400">Create a session to calibrate QA scoring</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((s) => {
            const sessionEvals = evals.filter((e) => e.session_id === s.id);
            const allSubmitted = sessionEvals.length > 0 && sessionEvals.every((e) => e.status === "submitted");
            return (
              <div key={s.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:border-teal-300 cursor-pointer" onClick={() => setSelected(s)}>
                <div className="flex items-center gap-3">
                  <Scale size={20} className="text-teal-600" />
                  <div className="flex-1">
                    <div className="font-semibold text-slate-800">{s.case_id}</div>
                    <div className="text-xs text-slate-500">Expert: {s.expert_name} · Coach TL: {s.coach_team_leader_name || "—"} · {s.project_name || ""}</div>
                  </div>
                  {s.calibration_result === "calibrated" && <span className="text-xs px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 flex items-center gap-1"><CheckCircle2 size={12} /> Calibrated</span>}
                  {s.calibration_result === "not_calibrated" && <span className="text-xs px-2 py-1 rounded-full bg-rose-50 text-rose-700 flex items-center gap-1"><XCircle size={12} /> Not Calibrated</span>}
                  {s.calibration_result === "pending" && <span className="text-xs px-2 py-1 rounded-full bg-amber-50 text-amber-700">Pending</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <NewSessionModal
          projects={projects}
          transactionTypes={transactionTypes}
          teamLeaders={teamLeaders}
          profile={profile}
          onClose={() => setModal(false)}
          onCreate={createSession}
        />
      )}
      {conduct && <ConductCalibModal ce={conduct} versions={versions} onClose={() => setConduct(null)} onSubmit={submitCalibEval} />}

      {createdSession && (
        <Dialog open onOpenChange={() => setCreatedSession(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-emerald-700">
                <Send size={20} /> Calibration Has Been Sent
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="flex items-center gap-2 bg-amber-50 rounded-lg p-3 border border-amber-200">
                <Clock size={18} className="text-amber-600" />
                <div>
                  <div className="text-sm font-semibold text-amber-800">Status: Pending</div>
                  <div className="text-xs text-amber-600">Awaiting participants to complete their evaluations</div>
                </div>
              </div>
              <div>
                <div className="flex items-center gap-2 mb-2 text-sm font-semibold text-slate-700">
                  <Users size={16} /> Assigned Participants
                </div>
                <div className="space-y-2">
                  {createdSession.participants.map((p, i) => (
                    <div key={i} className="flex items-center justify-between bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-semibold">
                          {p.name?.charAt(0)?.toUpperCase() || "?"}
                        </div>
                        <div>
                          <div className="text-sm font-medium text-slate-800">{p.name}</div>
                          <div className="text-xs text-slate-500 capitalize">{p.role?.replace("_", " ")}</div>
                        </div>
                      </div>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 capitalize">{p.status}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="text-xs text-slate-500 bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                Transaction ID: <strong>{createdSession.session.case_id}</strong>
                {createdSession.session.project_name ? ` · Project: ${createdSession.session.project_name}` : ""}
              </div>
            </div>
            <DialogFooter>
              <Button className="bg-teal-600 hover:bg-teal-700" onClick={() => setCreatedSession(null)}>Done</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function ConductCalibModal({ ce, versions, onClose, onSubmit }) {
  const [responses, setResponses] = useState(ce.responses || []);
  const version = versions?.find((v) => v.active) || versions?.[0];
  const structure = version?.structure || defaultScorecardStructure();
  const setResp = (attrId, value) => setResponses((rs) => {
    const ex = rs.find((r) => r.attribute_id === attrId);
    return ex ? rs.map((r) => (r.attribute_id === attrId ? { ...r, value } : r)) : [...rs, { attribute_id: attrId, value }];
  });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Calibration Evaluation — {ce.role.replace("_", " ")}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {(structure.sections || []).map((sec) => (
            <div key={sec.name} className="border border-slate-200 rounded-lg p-3">
              <h4 className="font-semibold text-slate-800 mb-2">{sec.name}</h4>
              {(sec.attributes || []).map((attr) => {
                const r = responses.find((x) => x.attribute_id === attr.id);
                return (
                  <div key={attr.id} className="flex items-center gap-3 py-1.5">
                    <div className="flex-1 text-sm">{attr.name}</div>
                    {["yes", "no"].map((v) => (
                      <button key={v} onClick={() => setResp(attr.id, v)} className={`px-3 py-1 text-xs rounded-md border ${r?.value === v ? (v === "yes" ? "bg-emerald-500 text-white border-emerald-500" : "bg-rose-500 text-white border-rose-500") : "bg-white border-slate-200 text-slate-600"}`}>{v === "yes" ? "Yes" : "No"}</button>
                    ))}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onSubmit(ce, responses, structure)}>Submit</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}