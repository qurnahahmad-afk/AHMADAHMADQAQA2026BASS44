import React, { useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useGlossary } from "@/lib/GlossaryContext";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, calculateScores, isEvaluationFailed, defaultScorecardStructure, logAudit, notifyUser } from "@/lib/qms";
import { usePolledData } from "@/lib/dataLoading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Play, Search, Pencil, Upload, FileSpreadsheet, Filter } from "lucide-react";
import StartEvalModal from "@/components/evaluations/StartEvalModal";
import ConductEval from "@/components/evaluations/ConductEval";
import EditEvalModal from "@/components/evaluations/EditEvalModal";
import { autoDetectRF } from "@/lib/rfDetection";
import { parseScorecardExcel } from "@/lib/scorecardParser";

export default function Evaluations() {
  const { term } = useGlossary();
  const { profile } = useProfile();
  const [tab, setTab] = useState("list");
  const [evals, setEvals] = useState([]);
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [agents, setAgents] = useState([]);
  const [forms, setForms] = useState([]);
  const [versions, setVersions] = useState([]);
  const [transactionTypes, setTransactionTypes] = useState([]);
  const [settings, setSettings] = useState({});
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ project: "", result: "" });
  const [startModal, setStartModal] = useState(null);
  const [conductEval, setConductEval] = useState(null);
  const [editEval, setEditEval] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const fileRef = useRef(null);

  const load = async () => {
    try {
      const results = await Promise.allSettled([
        base44.entities.Evaluation.list("-created_date", 500),
        base44.entities.Project.filter({ status: "active" }),
        base44.entities.LOB.list("-created_date", 500),
        base44.entities.UserProfile.filter({ role: "Agent", status: "active" }),
        base44.entities.EvaluationForm.list("-created_date", 200),
        base44.entities.EvaluationFormVersion.list("-created_date", 200),
        base44.entities.SystemSetting.list(),
        base44.entities.TransactionType.filter({ status: "active" }),
      ]);
      const v = (r, i = 0) => (results[i].status === "fulfilled" ? results[i].value : (r || []));
      setEvals(v([], 0));
      setProjects(v([], 1));
      setLobs(v([], 2));
      setAgents(v([], 3));
      setForms(v([], 4));
      setVersions(v([], 5));
      setTransactionTypes(v([], 7));
      if (results[6].status === "fulfilled") {
        const sm = {};
        (results[6].value || []).forEach((x) => (sm[x.key] = x.value));
        setSettings(sm);
      }
    } catch (err) {
      console.warn("Evaluations load failed:", err?.message || err);
    }
  };

  const { refresh: refreshEvals } = usePolledData(load, { interval: 30000 });

  const canCreate = hasPermission(profile, "Create Evaluation");
  const canEdit = hasPermission(profile, "Edit Evaluation");

  const filtered = evals.filter((e) => {
    if (filters.project && e.project_id !== filters.project) return false;
    if (filters.result && e.final_result !== filters.result) return false;
    if (search) {
      const q = search.toLowerCase();
      return e.case_id?.toLowerCase().includes(q) || e.agent_name?.toLowerCase().includes(q) || e.employee_code?.toLowerCase().includes(q);
    }
    return true;
  });

  const exportExcel = () => {
    const cols = ["Agent", "LOB", "Date", "Project", "Task", "Skill", "Transaction", "Coach", "Score"];
    const data = filtered.map((e) => [
      e.agent_name || "",
      e.lob_name || "",
      e.start_time ? new Date(e.start_time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "",
      e.project_name || "",
      e.transaction_type_name || "",
      e.interaction_id || "",
      e.case_id || "",
      e.evaluator_name || "",
      e.status === "completed" ? `${e.overall_score} ${e.final_result === "passed" ? "Pass" : "Failed"}` : "In Progress",
    ]);
    const csv = [cols.join(","), ...data.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "evaluations.xls"; a.click();
    URL.revokeObjectURL(url);
  };

  const startEvaluation = () => setStartModal({});

  const resolveForm = (projectId, lobId) => {
    const hasAttributes = (s) => (s?.sections || []).reduce((sum, sec) => sum + (sec.attributes?.length || 0), 0) > 0;
    const lob = lobs.find((l) => l.id === lobId);
    if (lob?.evaluation_form_id) {
      const v = versions.find((x) => x.form_id === lob.evaluation_form_id && x.active && hasAttributes(x.structure));
      if (v) return { form: forms.find((f) => f.id === lob.evaluation_form_id), version: v };
    }
    const proj = projects.find((p) => p.id === projectId);
    if (proj?.evaluation_form_id) {
      const v = versions.find((x) => x.form_id === proj.evaluation_form_id && x.active && hasAttributes(x.structure));
      if (v) return { form: forms.find((f) => f.id === proj.evaluation_form_id), version: v };
    }
    const activeVersion =
      versions.find((x) => x.active && hasAttributes(x.structure)) ||
      versions.find((x) => hasAttributes(x.structure)) ||
      versions[0];
    if (activeVersion) {
      return { form: forms.find((f) => f.id === activeVersion.form_id), version: activeVersion };
    }
    return null;
  };

  const beginEval = async (data) => {
    const resolved = resolveForm(data.project_id, data.lob_id);
    let structure = resolved?.version?.structure;
    const totalAttrs = (structure?.sections || []).reduce((s, sec) => s + (sec.attributes?.length || 0), 0);
    if (!structure || totalAttrs === 0) {
      structure = defaultScorecardStructure();
    }
    const agent = agents.find((a) => a.id === data.agent_id);
    const project = projects.find((p) => p.id === data.project_id);
    const lob = lobs.find((l) => l.id === data.lob_id);
    const newEval = await base44.entities.Evaluation.create({
      case_id: data.case_id,
      interaction_id: data.interaction_id || "",
      agent_id: data.agent_id,
      agent_name: agent?.full_name || "",
      employee_code: agent?.employee_code || "",
      project_id: data.project_id,
      project_name: project?.name || "",
      lob_id: data.lob_id,
      lob_name: lob?.name || "",
      transaction_type_name: data.transaction_type || "",
      evaluator_id: profile.user_id,
      evaluator_name: profile.full_name,
      form_id: resolved?.form?.id || "",
      scorecard_version_id: resolved?.version?.id || "",
      scorecard_version: resolved?.version?.version || "1.0",
      start_time: new Date().toISOString(),
      responses: [],
      metadata: {},
      status: "in_progress",
    });
    await logAudit({ action: "Evaluation created", module: "Evaluations", record_id: newEval.id });
    setStartModal(null);
    setConductEval({ ...newEval, structure });
  };

  const submitEval = async (evaluation, responses, structure, metadata) => {
    const scores = calculateScores(responses, structure);
    const failed = isEvaluationFailed(scores, settings);
    const end_time = new Date().toISOString();
    const duration_seconds = Math.round((new Date(end_time) - new Date(evaluation.start_time)) / 1000);
    const final_result = failed ? "failed" : "passed";
    const updated = {
      responses, metadata, ...scores, final_result, end_time, duration_seconds, status: "completed",
    };
    await base44.entities.Evaluation.update(evaluation.id, updated);
    await logAudit({ action: "Evaluation completed", module: "Evaluations", record_id: evaluation.id, new_value: updated });

    if (failed) {
      const slaHours = Number(settings.coaching_sla_hours || 24);
      // Find Team Leader and Quality Coach for this project
      const [teamLeaders, qualityCoaches] = await Promise.all([
        base44.entities.UserProfile.filter({ role: "Operation Team Leader", status: "active" }),
        base44.entities.UserProfile.filter({ role: "Quality Coach", status: "active" }),
      ]);
      const tl = teamLeaders.find((u) => (u.project_ids || []).includes(evaluation.project_id));
      const qc = qualityCoaches.find((u) => (u.project_ids || []).includes(evaluation.project_id));
      const coaching = await base44.entities.Coaching.create({
        case_id: evaluation.case_id,
        agent_id: evaluation.agent_id,
        agent_name: evaluation.agent_name,
        project_id: evaluation.project_id,
        project_name: evaluation.project_name,
        lob_id: evaluation.lob_id,
        lob_name: evaluation.lob_name,
        transaction_type_name: evaluation.transaction_type_name,
        evaluation_id: evaluation.id,
        assigned_coach_id: qc?.user_id || "",
        assigned_coach_name: qc?.full_name || "",
        team_leader_id: tl?.user_id || "",
        team_leader_name: tl?.full_name || "",
        quality_coach_id: qc?.user_id || "",
        quality_coach_name: qc?.full_name || "",
        status: "pending",
        due_date: new Date(Date.now() + slaHours * 3600 * 1000).toISOString(),
        sla_status: "within_sla",
      });
      await logAudit({ action: "Coaching created (auto)", module: "Coaching", record_id: coaching.id });
      if (evaluation.agent_id) {
        await notifyUser(evaluation.agent_id, "Evaluation Failed — Coaching Required", `Your evaluation for case ${evaluation.case_id} did not pass quality thresholds. A coaching session has been scheduled. Please coordinate with your Team Leader.`, "coaching", coaching.id, "Coaching", true);
      }
      if (tl?.user_id) {
        await notifyUser(tl.user_id, "Coaching Assigned — Failed Evaluation", `Agent ${evaluation.agent_name}'s evaluation (Case ${evaluation.case_id}) failed. A coaching session has been auto-assigned to you for follow-up.`, "coaching", coaching.id, "Coaching", true);
      }
      if (qc?.user_id) {
        await notifyUser(qc.user_id, "Coaching Assigned", `A coaching session has been auto-assigned for agent ${evaluation.agent_name} (Case ${evaluation.case_id}).`, "coaching", coaching.id, "Coaching", true);
      }
    }
    setConductEval(null);
    load();
    // Auto-detect Repeated Failure cases after evaluation submission
    if (failed) {
      try { await autoDetectRF(); } catch (e) { /* best-effort */ }
    }
  };

  const handleUploadScorecard = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const out = await parseScorecardExcel(file);
      const formName = out.form_name || file.name.replace(/\.[^.]+$/, "");
      const existing = (await base44.entities.EvaluationForm.filter({})).find(
        (f) => f.name.trim().toLowerCase() === formName.trim().toLowerCase()
      );
      const totalAttrs = (out.sections || []).reduce((sum, s) => sum + (s.attributes || []).length, 0);
      const structure = {
        sections: out.sections || [],
        scoring: out.scoring || {},
        formulas: out.formulas || [],
        metadata_fields: out.metadata_fields || [],
        metadata_options: out.metadata_options || {},
        glossary: out.glossary || {},
      };

      let form;
      if (existing) {
        form = existing;
        const versionNum = String(parseFloat(existing.current_version || "1.0") + 1);
        await base44.entities.EvaluationFormVersion.updateMany({ form_id: form.id, active: true }, { $set: { active: false } });
        await base44.entities.EvaluationFormVersion.create({
          form_id: form.id,
          version: versionNum,
          structure,
          active: true,
          import_warnings: out.warnings || [],
        });
        await base44.entities.EvaluationForm.update(form.id, { current_version: versionNum });
      } else {
        form = await base44.entities.EvaluationForm.create({
          name: formName,
          description: "Imported from Excel",
          status: "active",
          current_version: "1.0",
        });
        await base44.entities.EvaluationFormVersion.create({
          form_id: form.id,
          version: "1.0",
          structure,
          active: true,
          import_warnings: out.warnings || [],
        });
        await base44.entities.EvaluationForm.update(form.id, { current_version: "1.0" });
      }
      await logAudit({ action: "Scorecard uploaded", module: "Scorecards", record_id: form.id, new_value: { version: form.current_version, attributes: totalAttrs } });
      setUploadOpen(false);
      alert(`Scorecard "${formName}" ${existing ? "updated to v" + form.current_version : "imported"} successfully!\n\n• Sections: ${(out.sections || []).length}\n• Evaluation Attributes: ${totalAttrs}${out.warnings?.length ? "\n• Notes: " + out.warnings.join("; ") : ""}`);
      load();
    } catch (err) {
      alert("Scorecard upload failed: " + (err.message || err));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{term("EVALUATION")}s</h1>
          <p className="text-sm text-slate-500">{filtered.length} of {evals.length} evaluations</p>
        </div>
        <div className="flex gap-2">
          {hasPermission(profile, "Upload Scorecard") && <Button variant="outline" onClick={() => setUploadOpen(true)}><Upload size={16} className="mr-1" /> Upload Scorecard</Button>}
          <Button variant="outline" onClick={exportExcel}><FileSpreadsheet size={16} className="mr-1" /> Excel</Button>
          {canCreate && <Button className="bg-[#198754] hover:bg-[#157347]" onClick={startEvaluation}><Play size={16} className="mr-1" /> New {term("EVALUATION")}</Button>}
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="list">{term("EVALUATION")} History</TabsTrigger>
          <TabsTrigger value="scorecards">Scorecards</TabsTrigger>
        </TabsList>
        <TabsContent value="list" className="space-y-4">
          <div className="flex gap-2 items-center">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search agent, coach, ticket, case ID..." className="pl-9" />
            </div>
            <Button variant="outline" onClick={() => setShowFilters((s) => !s)}><Filter size={16} className="mr-1" /> Filters</Button>
          </div>
          {showFilters && (
            <div className="flex flex-wrap gap-2 items-end bg-white rounded-xl border border-slate-200 shadow-sm p-3">
              <div>
                <Label className="text-xs text-slate-500">Project</Label>
                <Select value={filters.project} onValueChange={(v) => setFilters((f) => ({ ...f, project: v }))}>
                  <SelectTrigger className="w-48 h-9"><SelectValue placeholder="All Projects" /></SelectTrigger>
                  <SelectContent>{projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-slate-500">Result</Label>
                <Select value={filters.result} onValueChange={(v) => setFilters((f) => ({ ...f, result: v }))}>
                  <SelectTrigger className="w-40 h-9"><SelectValue placeholder="All Results" /></SelectTrigger>
                  <SelectContent><SelectItem value="passed">Passed</SelectItem><SelectItem value="failed">Failed</SelectItem></SelectContent>
                </Select>
              </div>
              <Button variant="link" onClick={() => setFilters({ project: "", result: "" })} className="text-[#198754] ml-auto">Clear Filters</Button>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                    <th className="py-3 px-4">Agent</th>
                    <th className="py-3 px-4">LOB</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Project</th>
                    <th className="py-3 px-4">Task</th>
                    <th className="py-3 px-4">Skill</th>
                    <th className="py-3 px-4">Transaction</th>
                    <th className="py-3 px-4">Coach</th>
                    <th className="py-3 px-4 text-right">Score</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => {
                    const editable = canEdit && e.status === "completed";
                    return (
                      <tr key={e.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-medium text-slate-800">{e.agent_name}</td>
                        <td className="py-2.5 px-4 text-slate-600">{e.lob_name || "—"}</td>
                        <td className="py-2.5 px-4 text-slate-600">{e.start_time ? new Date(e.start_time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : new Date(e.created_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
                        <td className="py-2.5 px-4 text-slate-600">{e.project_name || "—"}</td>
                        <td className="py-2.5 px-4 text-slate-600">{e.transaction_type_name || "—"}</td>
                        <td className="py-2.5 px-4 text-slate-600">{e.interaction_id || "—"}</td>
                        <td className="py-2.5 px-4 text-slate-600">{e.case_id || "—"}</td>
                        <td className="py-2.5 px-4 text-slate-600">{e.evaluator_name || "—"}</td>
                        <td className="py-2.5 px-4 text-right">
                          {e.status === "completed" ? (
                            <span className={`text-xs font-semibold px-2 py-1 rounded-full ${e.final_result === "passed" ? "bg-[#d1e7dd] text-[#0f5132]" : "bg-[#f8d7da] text-[#842029]"}`}>{e.overall_score} {e.final_result === "passed" ? "Pass" : "Failed"}</span>
                          ) : <span className="text-xs text-amber-600">In Progress</span>}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {editable ? (
                            <Button variant="ghost" size="icon" onClick={() => setEditEval(e)} title="Edit evaluation"><Pencil size={15} className="text-slate-500" /></Button>
                          ) : <span className="text-slate-300">—</span>}
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && <tr><td colSpan={10} className="py-8 text-center text-slate-400">No evaluations yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>
        <TabsContent value="scorecards" className="space-y-3">
          {forms.map((f) => {
            const vs = versions.filter((v) => v.form_id === f.id);
            return (
              <div key={f.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">{f.name}</div>
                    <div className="text-xs text-slate-500">Current version: {f.current_version} · {vs.length} version(s)</div>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full ${f.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{f.status}</span>
                </div>
                <div className="mt-2 flex gap-2 flex-wrap">
                  {vs.map((v) => (
                    <span key={v.id} className="text-xs px-2 py-1 rounded-md bg-slate-100 text-slate-600">v{v.version} {v.active ? "· active" : ""}</span>
                  ))}
                </div>
              </div>
            );
          })}
          {forms.length === 0 && <div className="text-center text-slate-400 py-12">No scorecards uploaded yet. Use "Upload Scorecard" to import an Excel form.</div>}
        </TabsContent>
      </Tabs>

      {startModal && <StartEvalModal projects={projects} lobs={lobs} agents={agents} evals={evals} transactionTypes={transactionTypes} onClose={() => setStartModal(null)} onStart={beginEval} />}
      {conductEval && <ConductEval evaluation={conductEval} structure={conductEval.structure} onClose={() => setConductEval(null)} onSubmit={submitEval} />}
      {editEval && <EditEvalModal evaluation={editEval} versions={versions} settings={settings} profile={profile} onClose={() => setEditEval(null)} onDone={load} />}

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Upload Excel Scorecard</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-500">Upload an Excel evaluation form. The system will analyze its structure (sections, attributes, weights, critical classifications) and create a dynamic scorecard version.</p>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleUploadScorecard} className="block w-full text-sm" />
          <DialogFooter><Button variant="outline" onClick={() => setUploadOpen(false)}>Cancel</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}