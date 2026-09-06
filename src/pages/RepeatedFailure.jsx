import React, { useEffect, useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useGlossary } from "@/lib/GlossaryContext";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, logAudit, notifyUser } from "@/lib/qms";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertTriangle, RefreshCw, GraduationCap, FileCheck, ClipboardCheck, Award, Clock, CheckCircle2, XCircle, Eye } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import RFStageIndicator from "@/components/repeated-failure/RFStageIndicator";
import AssessmentBuilder from "@/components/repeated-failure/AssessmentBuilder";
import AssessmentTaker, { AssessmentResultBadge } from "@/components/repeated-failure/AssessmentTaker";
import InlineEvaluation from "@/components/repeated-failure/InlineEvaluation";
import { autoDetectRF } from "@/lib/rfDetection";

const STAGE_LABELS = {
  detected: "RF Detected",
  coaching_pending: "Coaching Pending",
  coaching_completed: "Coaching Completed",
  assessment_pending: "Assessment Pending",
  assessment_submitted: "Assessment Submitted",
  assessment_passed: "Assessment Passed",
  assessment_failed: "Assessment Failed",
  eval_request_pending: "Eval Requested",
  eval_request_waiting: "Eval Waiting (24h)",
  eval_in_progress: "Evaluation In Progress",
  eval_passed: "Evaluation Passed",
  eval_failed: "Evaluation Failed",
  training_shadowing_created: "Training Created (Inactive)",
  training_shadowing_active: "Training Active",
  closed: "Closed",
};

const addHistory = (rf, step, by) => [...(rf.workflow_history || []), { step, date: new Date().toISOString(), by: by || "System" }];

export default function RepeatedFailure() {
  const { term } = useGlossary();
  const { profile } = useProfile();
  const [cases, setCases] = useState([]);
  const [coachings, setCoachings] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [evals, setEvals] = useState([]);
  const [allEvals, setAllEvals] = useState([]);
  const [settings, setSettings] = useState({});
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("new");
  const [showAssessmentBuilder, setShowAssessmentBuilder] = useState(false);
  const [showAssessmentTaker, setShowAssessmentTaker] = useState(null);
  const [showInlineEval, setShowInlineEval] = useState(false);
  const [showCoachingModal, setShowCoachingModal] = useState(false);

  const load = async () => {
    try {
      const results = await Promise.allSettled([
        base44.entities.RFCase.list("-created_date", 200),
        base44.entities.Coaching.list("-created_date", 200),
        base44.entities.Assessment.list("-created_date", 200),
        base44.entities.Evaluation.list("-created_date", 200),
        base44.entities.SystemSetting.list(),
      ]);
      const v = (i) => (results[i].status === "fulfilled" ? results[i].value : []);
      setCases(Array.isArray(v(0)) ? v(0) : []);
      setCoachings(Array.isArray(v(1)) ? v(1) : []);
      setAssessments(Array.isArray(v(2)) ? v(2) : []);
      const allEvalData = Array.isArray(v(3)) ? v(3) : [];
      setEvals(allEvalData.filter((e) => e && e.status === "completed"));
      setAllEvals(allEvalData);
      const sm = {}; (Array.isArray(v(4)) ? v(4) : []).forEach((x) => { if (x) sm[x.key] = x.value; });
      setSettings(sm);
    } catch (e) {
      console.warn("RF load error", e);
    }
  };

  useEffect(() => {
    (async () => {
      await load();
      // Auto-run RF detection after data loads
      const result = await autoDetectRF();
      if (result.created > 0) load();
    })();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  // Manual detection trigger (also auto-runs on page load via useEffect)
  const detectRF = async () => {
    const result = await autoDetectRF();
    if (result.created > 0) load();
  };

  // Check if training/shadowing should be activated (new eval with critical after training created)
  const checkTrainingActivation = async (rf) => {
    if (!rf.training_shadowing_created || rf.training_shadowing_active) return;
    const since = new Date(rf.trigger_date);
    const newCriticalEvals = allEvals.filter((e) =>
      e.agent_id === rf.agent_id &&
      new Date(e.created_date) > since &&
      (e.has_customer_critical || e.has_business_critical || e.has_compliance_error)
    );
    if (newCriticalEvals.length > 0) {
      await base44.entities.RFCase.update(rf.id, {
        training_shadowing_active: true,
        training_shadowing_triggered_eval: newCriticalEvals[0].id,
        current_stage: "training_shadowing_active",
        status: "Training Active",
        workflow_history: addHistory(rf, "Training/Shadowing Activated — New Critical Evaluation Detected", profile?.full_name),
      });
      await logAudit({ action: "Training activated", module: "Repeated Failure", record_id: rf.id });
      load();
    }
  };

  // Check if 24h eval wait period has passed
  const checkEvalWait = (rf) => {
    if (rf.current_stage !== "eval_request_waiting") return false;
    if (!rf.eval_available_at) return false;
    return new Date() >= new Date(rf.eval_available_at);
  };

  // ---- Workflow Actions ----

  const startCoaching = async (data) => {
    const coaching = await base44.entities.Coaching.create({
      agent_id: selected.agent_id,
      agent_name: selected.agent_name,
      project_id: selected.project_id,
      project_name: selected.project_name,
      lob_id: selected.lob_id,
      lob_name: selected.lob_name,
      transaction_type_name: selected.transaction_type_name,
      assigned_coach_id: profile.user_id,
      assigned_coach_name: profile.full_name,
      status: "pending",
      due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      details: data.details,
      action_plan: data.action_plan,
    });

    await base44.entities.RFCase.update(selected.id, {
      coaching_id: coaching.id,
      current_stage: "coaching_pending",
      status: "Coaching Pending",
      assigned_coach_id: profile.user_id,
      assigned_coach_name: profile.full_name,
      workflow_history: addHistory(selected, "Coaching Session Created", profile?.full_name),
    });

    await logAudit({ action: "RF Coaching created", module: "Repeated Failure", record_id: selected.id });

    // Notify the assigned coach
    await notifyUser(profile.user_id, "Coaching Assigned", `Coaching session for ${selected.agent_name} (RF) is pending.`, "coaching", coaching.id, "Coaching", true);

    setShowCoachingModal(false);
    load();
  };

  const completeCoaching = async () => {
    if (!selected.coaching_id) return;
    await base44.entities.Coaching.update(selected.coaching_id, {
      status: "completed",
      completion_date: new Date().toISOString(),
    });
    await base44.entities.RFCase.update(selected.id, {
      current_stage: "coaching_completed",
      status: "Coaching Completed",
      workflow_history: addHistory(selected, "Coaching Session Completed", profile?.full_name),
    });
    await logAudit({ action: "RF Coaching completed", module: "Repeated Failure", record_id: selected.id });
    load();
  };

  const saveAssessment = async (data) => {
    const assessment = await base44.entities.Assessment.create({
      rf_case_id: selected.id,
      coach_id: profile.user_id,
      coach_name: profile.full_name,
      agent_id: selected.agent_id,
      agent_name: selected.agent_name,
      project_id: selected.project_id,
      project_name: selected.project_name,
      title: data.title,
      questions: data.questions,
      passing_score: data.passing_score,
      max_score: data.max_score,
      status: data.sendToAgent ? "sent" : "draft",
      result: "pending",
      attempt_number: (assessments.filter((a) => a.rf_case_id === selected.id).length || 0) + 1,
    });

    await base44.entities.RFCase.update(selected.id, {
      assessment_id: assessment.id,
      current_stage: data.sendToAgent ? "assessment_pending" : "detected",
      status: data.sendToAgent ? "Assessment Pending" : selected.status,
      workflow_history: addHistory(selected, data.sendToAgent ? `Assessment Sent to Agent (Attempt ${assessment.attempt_number})` : "Assessment Draft Saved", profile?.full_name),
    });

    await logAudit({ action: "RF Assessment created", module: "Repeated Failure", record_id: selected.id });

    if (data.sendToAgent) {
      await notifyUser(selected.agent_id, "Assessment Assigned", `You have a new assessment: ${data.title}. Please complete and submit.`, "assessment", assessment.id, "Assessment", true);
    }

    setShowAssessmentBuilder(false);
    load();
  };

  const submitAssessment = async (result) => {
    if (!showAssessmentTaker) return;
    const passed = result.result === "passed";
    await base44.entities.Assessment.update(showAssessmentTaker.id, {
      status: "submitted",
      agent_responses: result.responses,
      score: result.score,
      max_score: result.max_score,
      result: passed ? "passed" : "failed",
      submitted_at: new Date().toISOString(),
    });

    await base44.entities.RFCase.update(selected.id, {
      current_stage: passed ? "assessment_passed" : "assessment_failed",
      status: passed ? "Assessment Passed" : "Assessment Failed",
      workflow_history: addHistory(selected, `Assessment ${passed ? "Passed" : "Failed"} (${result.percentage}%)`, selected.agent_name),
    });

    await logAudit({ action: `RF Assessment ${passed ? "passed" : "failed"}`, module: "Repeated Failure", record_id: selected.id });

    // Notify coach of result
    await notifyUser(
      profile.user_id,
      `Assessment ${passed ? "Passed" : "Failed"}`,
      `Agent ${selected.agent_name} ${passed ? "passed" : "failed"} the assessment with ${result.percentage}%.`,
      "assessment",
      showAssessmentTaker.id,
      "Assessment",
      true
    );

    if (passed) {
      // Notify operations that agent passed assessment
      const otlId = selected.assigned_otl_id;
      if (otlId) {
        await notifyUser(otlId, "Assessment Passed — Ready for Eval Request", `Agent ${selected.agent_name} passed the RF assessment. You can now request a quality evaluation after 24 hours.`, "rf", selected.id, "RFCase", true);
      }
    }

    setShowAssessmentTaker(null);
    load();
  };

  const requestEvaluation = async () => {
    const now = new Date();
    const availableAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours
    await base44.entities.RFCase.update(selected.id, {
      current_stage: "eval_request_waiting",
      status: "Eval Requested (24h Wait)",
      eval_request_date: now.toISOString(),
      eval_available_at: availableAt.toISOString(),
      workflow_history: addHistory(selected, "Quality Evaluation Requested — 24h Wait Period Started", profile?.full_name),
    });
    await logAudit({ action: "RF Eval requested", module: "Repeated Failure", record_id: selected.id });

    // Notify the assigned quality coach
    const qcId = selected.assigned_quality_id;
    if (qcId) {
      await notifyUser(qcId, "Quality Evaluation Requested", `A quality evaluation has been requested for ${selected.agent_name}. Available after 24 hours.`, "rf", selected.id, "RFCase", true);
    }

    load();
  };

  const startInlineEval = async () => {
    if (!checkEvalWait(selected)) return;
    await base44.entities.RFCase.update(selected.id, {
      current_stage: "eval_in_progress",
      status: "Evaluation In Progress",
      workflow_history: addHistory(selected, "Inline Evaluation Started", profile?.full_name),
    });
    setShowInlineEval(true);
    load();
  };

  const submitInlineEval = async ({ evaluation, score, passed, remarks }) => {
    await base44.entities.RFCase.update(selected.id, {
      evaluation_id: evaluation.id,
      eval_remarks: remarks,
      current_stage: passed ? "eval_passed" : "eval_failed",
      status: passed ? "Evaluation Passed" : "Evaluation Failed",
      workflow_history: addHistory(selected, `Evaluation ${passed ? "Passed" : "Failed"} — Score: ${score}% — Remarks: ${remarks}`, profile?.full_name),
    });
    await logAudit({ action: `RF Eval ${passed ? "passed" : "failed"}`, module: "Repeated Failure", record_id: selected.id });

    if (passed) {
      // Notify operations to confirm
      const otlId = selected.assigned_otl_id;
      if (otlId) {
        await notifyUser(otlId, "Evaluation Passed — Confirm Completion", `Agent ${selected.agent_name} passed the RF evaluation (${score}%). Please confirm process completion.`, "rf", selected.id, "RFCase", true);
      }
    } else {
      // Move to Training/Shadowing
      await base44.entities.RFCase.update(selected.id, {
        training_shadowing_created: true,
        training_shadowing_active: false,
        workflow_history: addHistory(selected, "Evaluation Failed — Training/Shadowing Created (Inactive)", profile?.full_name),
      });
      await notifyUser(selected.agent_id, "Training & Shadowing Required", `Your evaluation did not pass. Training & Shadowing will be activated upon next critical evaluation.`, "rf", selected.id, "RFCase", true);
    }

    setShowInlineEval(false);
    load();
  };

  const confirmCompletion = async () => {
    await base44.entities.RFCase.update(selected.id, {
      operations_confirmed: true,
      operations_confirmed_at: new Date().toISOString(),
      current_stage: "closed",
      status: "Closed",
      queue_status: "returned_to_queue",
      closed_at: new Date().toISOString(),
      workflow_history: addHistory(selected, "Process Completed — Operations Confirmed — Agent Returned to Queue", profile?.full_name),
    });
    await logAudit({ action: "RF process closed", module: "Repeated Failure", record_id: selected.id });
    load();
  };

  // ---- Derived data ----
  const caseCoachings = useMemo(() => coachings.filter((c) => c.agent_id === selected?.agent_id), [coachings, selected]);
  const caseAssessments = useMemo(() => assessments.filter((a) => a.rf_case_id === selected?.id), [assessments, selected]);
  const currentAssessment = caseAssessments.find((a) => a.id === selected?.assessment_id) || caseAssessments[caseAssessments.length - 1];
  const currentCoaching = coachings.find((c) => c.id === selected?.coaching_id);

  const newlyDetected = cases.filter((c) => c.current_stage === "detected");
  const activeCases = cases.filter((c) => c.current_stage !== "closed" && c.current_stage !== "detected");
  const closedCases = cases.filter((c) => c.current_stage === "closed");
  const tabCases = tab === "new" ? newlyDetected : tab === "active" ? activeCases : closedCases;

  const isQualityCoach = profile?.role === "Quality Coach" || hasPermission(profile, "Conduct RF Coaching");
  const isOperation = profile?.role === "Operation Team Leader" || hasPermission(profile, "Request RF Evaluation");

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Repeated Failure</h1>
          <p className="text-sm text-slate-500">Agents with critical errors within 4 months — full workflow management</p>
        </div>
        <div className="flex gap-2">
          {hasPermission(profile, "Create RF") && <Button variant="outline" onClick={detectRF}><AlertTriangle size={16} className="mr-1" /> Run Detection</Button>}
          <Button variant="outline" onClick={load}><RefreshCw size={16} className="mr-1" /> Refresh</Button>
        </div>
      </div>

      {/* Detection Rules */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex items-start gap-2">
          <AlertTriangle size={18} className="text-amber-500 mt-0.5 shrink-0" />
          <div>
            <h3 className="font-semibold text-slate-800 text-sm">Repeated Failure Detection Rules (within 4 months):</h3>
            <ul className="list-disc list-inside text-sm text-slate-600 mt-1.5 space-y-0.5">
              <li>1+ Customer Critical Errors</li>
              <li>1+ Business Critical Errors</li>
              <li>1+ Compliance Critical Errors</li>
              <li>1+ combination of all Critical Errors (Customer + Business + Compliance)</li>
              <li>4+ Non-Critical Errors</li>
            </ul>
            <div className="mt-3 p-2.5 bg-amber-50 rounded-lg border border-amber-200">
              <p className="text-xs text-amber-700 font-medium">⚠ Training & Shadowing is created when evaluation FAILS, but remains INACTIVE until a new evaluation with a critical error is conducted.</p>
            </div>
          </div>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="new"><AlertTriangle size={14} className="mr-1" /> Newly Detected ({newlyDetected.length})</TabsTrigger>
          <TabsTrigger value="active"><Clock size={14} className="mr-1" /> Active ({activeCases.length})</TabsTrigger>
          <TabsTrigger value="closed"><CheckCircle2 size={14} className="mr-1" /> Closed ({closedCases.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Case List */}
        <div className="lg:col-span-1 space-y-2">
          {tabCases.map((c) => (
            <button key={c.id} onClick={() => { setSelected(c); checkTrainingActivation(c); }} className={`w-full text-left bg-white rounded-xl border p-3 shadow-sm transition ${selected?.id === c.id ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200 hover:border-slate-300"}`}>
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} className={c.level === 3 ? "text-rose-600" : c.level === 2 ? "text-amber-600" : "text-indigo-600"} />
                <div className="font-medium text-slate-800 truncate">{c.agent_name}</div>
                <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">L{c.level}</span>
              </div>
              <div className="text-xs text-slate-500 mt-1">{STAGE_LABELS[c.current_stage] || c.status}</div>
              {c.training_shadowing_created && !c.training_shadowing_active && (
                <div className="text-xs text-amber-600 mt-0.5 font-medium">⏸ Training Inactive</div>
              )}
              {c.training_shadowing_active && (
                <div className="text-xs text-orange-600 mt-0.5 font-medium">▶ Training Active</div>
              )}
            </button>
          ))}
          {tabCases.length === 0 && <div className="text-center text-slate-400 py-8">No {tab} cases.</div>}
        </div>

        {/* Detail Panel */}
        <div className="lg:col-span-2">
          {selected ? (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">{selected.agent_name}</h2>
                  <p className="text-sm text-slate-500">Level {selected.level} · Triggered {new Date(selected.trigger_date).toLocaleDateString()}</p>
                </div>
                <Badge className={selected.current_stage === "closed" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}>
                  {STAGE_LABELS[selected.current_stage] || selected.status}
                </Badge>
              </div>

              {/* Stage Indicator */}
              <RFStageIndicator currentStage={selected.current_stage} failedStage={selected.current_stage === "eval_failed" ? "eval_failed" : selected.current_stage === "assessment_failed" ? "assessment_failed" : null} />

              {/* Info Grid */}
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-slate-500">Triggering Cases:</span> <span className="font-medium">{(selected.triggering_case_ids || []).join(", ") || "—"}</span></div>
                <div><span className="text-slate-500">Error Types:</span> <span className="font-medium">{(selected.triggering_error_types || []).join(", ") || "—"}</span></div>
                <div><span className="text-slate-500">Queue Status:</span> <span className="font-medium">{(selected.queue_status || "in_queue").replace(/_/g, " ")}</span></div>
                <div><span className="text-slate-500">Assigned Coach:</span> <span className="font-medium">{selected.assigned_coach_name || "—"}</span></div>
              </div>

              {/* Workflow Actions — Contextual based on stage */}
              <div className="border-t border-slate-100 pt-4">
                <h4 className="text-sm font-semibold text-slate-700 mb-2">Workflow Actions</h4>
                <div className="flex flex-wrap gap-2">
                  {/* Stage: Detected → Create Coaching */}
                  {selected.current_stage === "detected" && isQualityCoach && (
                    <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700" onClick={() => setShowCoachingModal(true)}>
                      <GraduationCap size={14} className="mr-1" /> Create Coaching Session
                    </Button>
                  )}

                  {/* Stage: Coaching Pending → Complete Coaching */}
                  {selected.current_stage === "coaching_pending" && isQualityCoach && (
                    <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={completeCoaching}>
                      <CheckCircle2 size={14} className="mr-1" /> Complete Coaching
                    </Button>
                  )}

                  {/* Stage: Coaching Completed → Create Assessment */}
                  {selected.current_stage === "coaching_completed" && isQualityCoach && (
                    <Button size="sm" className="bg-purple-600 hover:bg-purple-700" onClick={() => setShowAssessmentBuilder(true)}>
                      <FileCheck size={14} className="mr-1" /> Create Assessment Form
                    </Button>
                  )}

                  {/* Stage: Assessment Pending → Agent can take assessment */}
                  {selected.current_stage === "assessment_pending" && currentAssessment && (
                    <Button size="sm" variant="outline" onClick={() => setShowAssessmentTaker(currentAssessment)}>
                      <Eye size={14} className="mr-1" /> Take Assessment (Agent)
                    </Button>
                  )}

                  {/* Stage: Assessment Failed → Create New Assessment */}
                  {selected.current_stage === "assessment_failed" && isQualityCoach && (
                    <Button size="sm" className="bg-purple-600 hover:bg-purple-700" onClick={() => setShowAssessmentBuilder(true)}>
                      <FileCheck size={14} className="mr-1" /> Create New Assessment (Retake)
                    </Button>
                  )}

                  {/* Stage: Assessment Passed → Operations can request evaluation */}
                  {selected.current_stage === "assessment_passed" && isOperation && (
                    <Button size="sm" className="bg-amber-600 hover:bg-amber-700" onClick={requestEvaluation}>
                      <Clock size={14} className="mr-1" /> Request Quality Evaluation
                    </Button>
                  )}

                  {/* Stage: Eval Request Waiting → Check if 24h passed */}
                  {selected.current_stage === "eval_request_waiting" && (
                    <div className="flex items-center gap-2">
                      {checkEvalWait(selected) ? (
                        isQualityCoach && <Button size="sm" className="bg-blue-600 hover:bg-blue-700" onClick={startInlineEval}>
                          <ClipboardCheck size={14} className="mr-1" /> Start Evaluation
                        </Button>
                      ) : (
                        <div className="flex items-center gap-1.5 text-sm text-amber-600 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
                          <Clock size={14} className="animate-pulse" />
                          Available in: {Math.ceil((new Date(selected.eval_available_at) - new Date()) / (1000 * 60 * 60))}h {Math.ceil((new Date(selected.eval_available_at) - new Date()) / (1000 * 60)) % 60}m
                        </div>
                      )}
                    </div>
                  )}

                  {/* Stage: Eval Passed → Operations confirms */}
                  {selected.current_stage === "eval_passed" && isOperation && !selected.operations_confirmed && (
                    <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={confirmCompletion}>
                      <CheckCircle2 size={14} className="mr-1" /> Confirm Process Completion
                    </Button>
                  )}

                  {/* Stage: Eval Failed → Training/Shadowing created (inactive) */}
                  {selected.current_stage === "eval_failed" && (
                    <div className="flex items-center gap-1.5 text-sm text-orange-600 bg-orange-50 px-3 py-1.5 rounded-lg border border-orange-200">
                      <Award size={14} />
                      Training & Shadowing created — Inactive until new critical evaluation
                    </div>
                  )}

                  {/* Stage: Training Active */}
                  {selected.current_stage === "training_shadowing_active" && isQualityCoach && (
                    <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700" onClick={() => setShowCoachingModal(true)}>
                      <GraduationCap size={14} className="mr-1" /> Conduct Training Session
                    </Button>
                  )}
                </div>
              </div>

              {/* Coaching Section (shared with Coaching page) */}
              {caseCoachings.length > 0 && (
                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                    <GraduationCap size={14} /> Coaching Sessions ({caseCoachings.length})
                    <span className="text-xs text-slate-400 font-normal">— also visible in Coaching page</span>
                  </h4>
                  <div className="space-y-1.5">
                    {caseCoachings.map((c) => (
                      <div key={c.id} className={`text-xs rounded-lg p-2.5 border flex items-center gap-2 ${c.status === "pending" || c.status === "in_progress" ? "bg-rose-50 border-rose-300 border-2 animate-flash" : c.status === "completed" ? "bg-emerald-50 border-emerald-200" : "bg-slate-50 border-slate-200"}`}>
                        <GraduationCap size={14} className={c.status === "completed" ? "text-emerald-600" : "text-rose-600"} />
                        <div className="flex-1">
                          <div className="font-medium text-slate-700">Coach: {c.assigned_coach_name || "—"}</div>
                          <div className="text-slate-500">Status: {c.status.replace(/_/g, " ")}</div>
                          {c.details && <div className="text-slate-400 mt-0.5 truncate">{c.details}</div>}
                        </div>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${c.status === "completed" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                          {c.status.replace(/_/g, " ")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Assessment Section */}
              {caseAssessments.length > 0 && (
                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                    <FileCheck size={14} /> Assessments ({caseAssessments.length})
                  </h4>
                  <div className="space-y-1.5">
                    {caseAssessments.map((a) => (
                      <div key={a.id} className="text-xs bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                        <div className="flex items-center justify-between">
                          <div className="font-medium text-slate-700">{a.title} <span className="text-slate-400">· Attempt {a.attempt_number}</span></div>
                          {a.status === "submitted" || a.status === "passed" || a.status === "failed" ? (
                            <AssessmentResultBadge assessment={a} />
                          ) : (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">{a.status}</span>
                          )}
                        </div>
                        <div className="text-slate-500 mt-1">
                          {a.questions?.length || 0} questions · Passing: {a.passing_score}% · Coach: {a.coach_name}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Evaluation Section */}
              {selected.evaluation_id && (
                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                    <ClipboardCheck size={14} /> Quality Evaluation
                  </h4>
                  <div className="text-xs bg-blue-50 rounded-lg p-3 border border-blue-200">
                    <div className="flex items-center justify-between">
                      <div className="font-medium text-slate-700">Score: {selected.evaluation_id ? "—" : "—"}</div>
                      {selected.current_stage === "eval_passed" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-medium"><CheckCircle2 size={14} /> Passed</span>
                      ) : selected.current_stage === "eval_failed" ? (
                        <span className="inline-flex items-center gap-1 text-rose-600 font-medium"><XCircle size={14} /> Failed</span>
                      ) : null}
                    </div>
                    {selected.eval_remarks && (
                      <div className="mt-2 text-slate-600">
                        <strong>Remarks:</strong> {selected.eval_remarks}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Workflow Timeline */}
              <div className="border-t border-slate-100 pt-4">
                <h4 className="text-sm font-semibold text-slate-700 mb-2">Workflow Timeline</h4>
                <div className="space-y-1.5">
                  {(selected.workflow_history || []).map((h, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-slate-600">
                      <div className={`w-2 h-2 rounded-full ${i === (selected.workflow_history || []).length - 1 ? "bg-indigo-500 ring-2 ring-indigo-200" : "bg-slate-300"}`} />
                      <span>{h.step}</span>
                      {h.by && <span className="text-slate-400">by {h.by}</span>}
                      <span className="text-slate-400 ml-auto">{new Date(h.date).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400">Select an RF case to view details.</div>
          )}
        </div>
      </div>

      {/* Modals */}
      {showCoachingModal && <CoachingModal onClose={() => setShowCoachingModal(false)} onSave={startCoaching} agentName={selected?.agent_name} />}
      {showAssessmentBuilder && <AssessmentBuilder agentName={selected?.agent_name} onSave={saveAssessment} onCancel={() => setShowAssessmentBuilder(false)} />}
      {showAssessmentTaker && <AssessmentTaker assessment={showAssessmentTaker} onSubmit={submitAssessment} onCancel={() => setShowAssessmentTaker(null)} />}
      {showInlineEval && <InlineEvaluation rfCase={selected} coachProfile={profile} onSubmit={submitInlineEval} onCancel={() => setShowInlineEval(false)} />}
    </div>
  );
}

function CoachingModal({ agentName, onClose, onSave }) {
  const [details, setDetails] = useState("");
  const [actionPlan, setActionPlan] = useState("");
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle className="flex items-center gap-2"><GraduationCap size={20} /> Create Coaching Session — {agentName}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Coaching Details</Label>
            <Textarea value={details} onChange={(e) => setDetails(e.target.value)} placeholder="What will be covered in this coaching session..." rows={3} />
          </div>
          <div>
            <Label>Action Plan</Label>
            <Textarea value={actionPlan} onChange={(e) => setActionPlan(e.target.value)} placeholder="Action plan for the agent..." rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave({ details, action_plan: actionPlan })} className="bg-indigo-600 hover:bg-indigo-700">Create Coaching</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}