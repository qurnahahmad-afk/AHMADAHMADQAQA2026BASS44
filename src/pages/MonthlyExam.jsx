import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useGlossary } from "@/lib/GlossaryContext";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, logAudit, notifyUser } from "@/lib/qms";
import { resilientAll, usePolledData } from "@/lib/dataLoading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, FileText, Play, Clock, CheckCircle2, XCircle, ClipboardList, Award, AlertTriangle } from "lucide-react";

const Q_TYPES = ["Multiple Choice", "Single Choice", "True/False", "Yes/No", "Short Answer", "Numeric", "Rating"];

export default function MonthlyExam() {
  const { term } = useGlossary();
  const { profile } = useProfile();
  const [exams, setExams] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [agents, setAgents] = useState([]);
  const [tab, setTab] = useState("exams");
  const [modal, setModal] = useState(null);
  const [take, setTake] = useState(null);

  const load = async () => {
    const [e, a, p, l, ag] = await resilientAll([
      base44.entities.Exam.list("-created_date", 200),
      base44.entities.ExamAttempt.list("-created_date", 500),
      base44.entities.Project.filter({ status: "active" }),
      base44.entities.LOB.list("-created_date", 500),
      base44.entities.UserProfile.filter({ role: "Agent", status: "active" }),
    ]);
    setExams(e || []); setAttempts(a || []); setProjects(p || []); setLobs(l || []); setAgents(ag || []);
  };
  usePolledData(load);

  const saveExam = async (data) => {
    const exam = await base44.entities.Exam.create({ ...data, creator_id: profile.user_id, status: "published", version: "1.0" });
    // create assignments
    const targetAgents = data.assignment_scope === "selected_agents" ? (data.assigned_agent_ids || []) : agents.filter((a) => a.project_ids?.includes(data.project_id)).map((a) => a.id);
    if (targetAgents.length) {
      await base44.entities.ExamAttempt.bulkCreate(targetAgents.map((aid) => ({ exam_id: exam.id, agent_id: aid, agent_name: agents.find((a) => a.id === aid)?.full_name || "", status: "not_started", passing_score: data.passing_score })));
      await Promise.allSettled(targetAgents.map((aid) => notifyUser(aid, "Exam Assigned", `A new exam "${data.name}" has been assigned to you.`, "exam", exam.id, "Exam")));
    }
    await logAudit({ action: "Exam published", module: "Exams", record_id: exam.id, new_value: { assigned: targetAgents.length } });
    setModal(null);
    load();
  };

  const startExam = async (exam, attempt) => {
    const updated = await base44.entities.ExamAttempt.update(attempt.id, { status: "in_progress", start_time: new Date().toISOString(), attempt_number: (attempt.attempt_number || 1) });
    setTake({ exam, attempt: { ...attempt, ...updated } });
  };

  const submitExam = async (exam, attempt, responses) => {
    let score = 0, maxScore = 0;
    (exam.questions || []).forEach((q) => {
      maxScore += q.score || 1;
      const r = responses.find((x) => x.question_id === q.id);
      if (r && r.answer === q.correct_answer) score += q.score || 1;
    });
    const percentage = maxScore ? Math.round((score / maxScore) * 1000) / 10 : 0;
    const result = percentage >= (attempt.passing_score || exam.passing_score || 90) ? "passed" : "failed";
    const end_time = new Date().toISOString();
    await base44.entities.ExamAttempt.update(attempt.id, { responses, score, max_score: maxScore, percentage, result, status: "submitted", end_time });
    await logAudit({ action: "Exam submitted", module: "Exams", record_id: attempt.id, new_value: { percentage, result } });
    if (exam.creator_id) await notifyUser(exam.creator_id, "Exam Submitted", `${attempt.agent_name} submitted exam "${exam.name}" — ${percentage}% (${result}).`, "exam", attempt.id, "ExamAttempt");
    setTake(null);
    load();
  };

  const createRetest = async (exam) => {
    const failed = attempts.filter((a) => a.exam_id === exam.id && a.result === "failed");
    if (failed.length) {
      await base44.entities.ExamAttempt.bulkCreate(failed.map((f) => ({ exam_id: exam.id, agent_id: f.agent_id, agent_name: f.agent_name, attempt_number: (f.attempt_number || 1) + 1, is_retest: true, status: "not_started", passing_score: exam.passing_score, original_exam_id: exam.id })));
      await Promise.allSettled(failed.map((f) => notifyUser(f.agent_id, "Retest Assigned", `A retest for "${exam.name}" has been assigned.`, "exam", exam.id, "Exam")));
    }
    await logAudit({ action: "Retest created", module: "Exams", record_id: exam.id, new_value: { count: failed.length } });
    load();
  };

  const myAttempts = attempts.filter((a) => a.agent_id === profile.user_id);
  const pending = attempts.filter((a) => a.status === "not_started" || a.status === "in_progress");
  const completed = attempts.filter((a) => a.status === "submitted");
  const failed = attempts.filter((a) => a.result === "failed");
  const passed = attempts.filter((a) => a.result === "passed");
  const passRate = completed.length ? Math.round((passed.length / completed.length) * 1000) / 10 : 0;

  const summaryCards = [
    { label: "Total Exams", value: exams.length, icon: ClipboardList, gradient: "from-indigo-500 to-violet-500" },
    { label: "Pass Rate", value: `${passRate}%`, icon: Award, gradient: "from-emerald-500 to-teal-500" },
    { label: "Pending", value: pending.length, icon: Clock, gradient: "from-amber-500 to-orange-500" },
    { label: "Failed", value: failed.length, icon: AlertTriangle, gradient: "from-rose-500 to-pink-500" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent">{term("EXAM")}</h1>
          <p className="text-sm text-slate-500">Monthly agent exams, assignments, retests and results.</p>
        </div>
        {hasPermission(profile, "Create Exam") && <Button className="bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-600 hover:to-violet-600 shadow-md shadow-indigo-500/20" onClick={() => setModal({})}><Plus size={16} className="mr-1" /> Create Exam</Button>}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summaryCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{c.label}</span>
                <span className={`p-2 rounded-xl bg-gradient-to-br ${c.gradient} text-white shadow-sm`}><Icon size={16} /></span>
              </div>
              <div className="mt-2 text-3xl font-bold text-slate-900">{c.value}</div>
            </div>
          );
        })}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="exams">Exams</TabsTrigger>
          <TabsTrigger value="my">My Exams</TabsTrigger>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="failed">Failed</TabsTrigger>
        </TabsList>

        <TabsContent value="exams" className="space-y-3">
          {exams.map((ex) => {
            const exAttempts = attempts.filter((a) => a.exam_id === ex.id);
            const passCount = exAttempts.filter((a) => a.result === "passed").length;
            const passRate = exAttempts.length ? Math.round((passCount / exAttempts.length) * 1000) / 10 : 0;
            return (
              <div key={ex.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <FileText size={20} className="text-indigo-600" />
                  <div className="flex-1">
                    <div className="font-semibold text-slate-800">{ex.name}</div>
                    <div className="text-xs text-slate-500">{ex.month} {ex.year} · Pass {ex.passing_score}% · {exAttempts.length} assigned · Pass rate {passRate}%</div>
                  </div>
                  <span className="text-xs px-2 py-1 rounded-full bg-indigo-50 text-indigo-700">{ex.status}</span>
                  {hasPermission(profile, "Create Retest") && exAttempts.some((a) => a.result === "failed") && <Button size="sm" variant="outline" onClick={() => createRetest(ex)}>Create Retest</Button>}
                </div>
              </div>
            );
          })}
          {exams.length === 0 && <div className="text-center text-slate-400 py-12">No exams yet.</div>}
        </TabsContent>

        <TabsContent value="my" className="space-y-2">
          {myAttempts.map((a) => {
            const ex = exams.find((e) => e.id === a.exam_id);
            return (
              <div key={a.id} className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm flex items-center gap-3">
                <div className="flex-1">
                  <div className="font-medium text-slate-800">{ex?.name || "Exam"}</div>
                  <div className="text-xs text-slate-500">Pass {a.passing_score}% · {a.is_retest ? "Retest" : "Attempt " + a.attempt_number}</div>
                </div>
                {a.status === "submitted" ? (
                  <span className={`text-xs px-2 py-1 rounded-full ${a.result === "passed" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{a.percentage}% · {a.result}</span>
                ) : (
                  <Button size="sm" onClick={() => startExam(ex, a)}><Play size={14} className="mr-1" /> Start</Button>
                )}
              </div>
            );
          })}
          {myAttempts.length === 0 && <div className="text-center text-slate-400 py-12">No exams assigned to you.</div>}
        </TabsContent>

        <TabsContent value="pending" className="space-y-2">
          {pending.map((a) => (
            <div key={a.id} className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm flex items-center gap-3">
              <Clock size={18} className="text-amber-500" />
              <div className="flex-1"><div className="font-medium text-slate-800">{a.agent_name}</div><div className="text-xs text-slate-500">{exams.find((e) => e.id === a.exam_id)?.name}</div></div>
              <span className="text-xs px-2 py-1 rounded-full bg-amber-50 text-amber-700">{a.status.replace("_", " ")}</span>
            </div>
          ))}
          {pending.length === 0 && <div className="text-center text-slate-400 py-8">No pending exams.</div>}
        </TabsContent>

        <TabsContent value="completed" className="space-y-2">
          {completed.map((a) => (
            <div key={a.id} className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm flex items-center gap-3">
              {a.result === "passed" ? <CheckCircle2 size={18} className="text-emerald-500" /> : <XCircle size={18} className="text-rose-500" />}
              <div className="flex-1"><div className="font-medium text-slate-800">{a.agent_name}</div><div className="text-xs text-slate-500">{exams.find((e) => e.id === a.exam_id)?.name} · {a.is_retest ? "Retest" : "Attempt " + a.attempt_number}</div></div>
              <span className={`text-xs px-2 py-1 rounded-full ${a.result === "passed" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{a.percentage}%</span>
            </div>
          ))}
          {completed.length === 0 && <div className="text-center text-slate-400 py-8">No completed exams.</div>}
        </TabsContent>

        <TabsContent value="failed" className="space-y-2">
          {failed.map((a) => (
            <div key={a.id} className="bg-white rounded-xl border border-rose-200 p-3 shadow-sm flex items-center gap-3">
              <XCircle size={18} className="text-rose-500" />
              <div className="flex-1"><div className="font-medium text-slate-800">{a.agent_name}</div><div className="text-xs text-slate-500">Score {a.percentage}% (pass {a.passing_score}%)</div></div>
            </div>
          ))}
          {failed.length === 0 && <div className="text-center text-slate-400 py-8">No failed exams.</div>}
        </TabsContent>
      </Tabs>

      {modal && <ExamModal projects={projects} lobs={lobs} agents={agents} onClose={() => setModal(null)} onSave={saveExam} />}
      {take && <TakeExam exam={take.exam} attempt={take.attempt} onClose={() => setTake(null)} onSubmit={submitExam} />}
    </div>
  );
}

function ExamModal({ projects, lobs, agents, onClose, onSave }) {
  const [name, setName] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [project_id, setPid] = useState("");
  const [lob_id, setLid] = useState("");
  const [passing_score, setPass] = useState("90");
  const [duration_minutes, setDur] = useState("30");
  const [assignment_scope, setScope] = useState("entire_lob");
  const [assigned_agent_ids, setAids] = useState([]);
  const [questions, setQuestions] = useState([{ id: "q1", text: "", type: "Multiple Choice", options: ["", "", "", ""], correct_answer: "", score: 1 }]);
  const projectLobs = lobs.filter((l) => l.project_id === project_id);
  const projectAgents = agents.filter((a) => a.project_ids?.includes(project_id));

  const setQ = (i, field, val) => setQuestions((qs) => qs.map((q, idx) => idx === i ? { ...q, [field]: val } : q));
  const setOpt = (qi, oi, val) => setQuestions((qs) => qs.map((q, idx) => idx === qi ? { ...q, options: q.options.map((o, oi2) => oi2 === oi ? val : o) } : q));

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Create Exam</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Exam Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Month</Label><Input value={month} onChange={(e) => setMonth(e.target.value)} placeholder="August" /></div>
            <div><Label>Year</Label><Input value={year} onChange={(e) => setYear(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Project</Label><Select value={project_id} onValueChange={setPid}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent>{projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>LOB</Label><Select value={lob_id} onValueChange={setLid}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent>{projectLobs.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div><Label>Passing %</Label><Input type="number" value={passing_score} onChange={(e) => setPass(e.target.value)} /></div>
            <div><Label>Duration (min)</Label><Input type="number" value={duration_minutes} onChange={(e) => setDur(e.target.value)} /></div>
            <div><Label>Assignment</Label><Select value={assignment_scope} onValueChange={setScope}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="entire_lob">Entire Project</SelectItem><SelectItem value="selected_agents">Selected Agents</SelectItem></SelectContent></Select></div>
          </div>
          {assignment_scope === "selected_agents" && (
            <div className="border border-slate-200 rounded-lg p-2 max-h-32 overflow-y-auto space-y-1">
              {projectAgents.map((a) => (
                <label key={a.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={assigned_agent_ids.includes(a.id)} onChange={() => setAids((p) => p.includes(a.id) ? p.filter((x) => x !== a.id) : [...p, a.id])} /> {a.full_name}</label>
              ))}
            </div>
          )}
          <div>
            <div className="flex items-center justify-between mb-2"><Label>Questions</Label><Button size="sm" variant="outline" onClick={() => setQuestions((qs) => [...qs, { id: `q${qs.length + 1}`, text: "", type: "Multiple Choice", options: ["", "", "", ""], correct_answer: "", score: 1 }])}><Plus size={14} /></Button></div>
            <div className="space-y-3">
              {questions.map((q, i) => (
                <div key={i} className="border border-slate-200 rounded-lg p-3 space-y-2">
                  <Input placeholder={`Question ${i + 1}`} value={q.text} onChange={(e) => setQ(i, "text", e.target.value)} />
                  <div className="grid grid-cols-2 gap-2">
                    <Select value={q.type} onValueChange={(v) => setQ(i, "type", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Q_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
                    <Input type="number" placeholder="Score" value={q.score} onChange={(e) => setQ(i, "score", Number(e.target.value))} />
                  </div>
                  {(q.type === "Multiple Choice" || q.type === "Single Choice") && (
                    <div className="grid grid-cols-2 gap-1">
                      {q.options.map((o, oi) => <Input key={oi} placeholder={`Option ${String.fromCharCode(65 + oi)}`} value={o} onChange={(e) => setOpt(i, oi, e.target.value)} />)}
                    </div>
                  )}
                  <Input placeholder="Correct answer (e.g. A or option text)" value={q.correct_answer} onChange={(e) => setQ(i, "correct_answer", e.target.value)} />
                </div>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!name || !project_id} onClick={() => onSave({ name, month, year, project_id, lob_id, passing_score: Number(passing_score), duration_minutes: Number(duration_minutes), assignment_scope, assigned_agent_ids, questions })}>Publish Exam</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TakeExam({ exam, attempt, onClose, onSubmit }) {
  const [responses, setResponses] = useState([]);
  const [remaining, setRemaining] = useState((exam.duration_minutes || 30) * 60);
  const [autoSubmit] = useState({ fn: null });

  useEffect(() => {
    const t = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          clearInterval(t);
          if (autoSubmit.fn) autoSubmit.fn();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const handleSubmit = () => onSubmit(exam, attempt, responses);
  autoSubmit.fn = handleSubmit;

  const setAns = (qid, answer) => setResponses((rs) => {
    const ex = rs.find((r) => r.question_id === qid);
    return ex ? rs.map((r) => (r.question_id === qid ? { ...r, answer } : r)) : [...rs, { question_id: qid, answer }];
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="flex items-center justify-between">{exam.name} <span className="text-sm font-mono text-indigo-600">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</span></DialogTitle></DialogHeader>
        <div className="space-y-3">
          {(exam.questions || []).map((q, i) => (
            <div key={q.id} className="border border-slate-200 rounded-lg p-3">
              <div className="font-medium text-slate-800 mb-2">{i + 1}. {q.text} <span className="text-xs text-slate-400">({q.score} pts)</span></div>
                  {(q.type === "Multiple Choice" || q.type === "Single Choice") && (
                    <div className="space-y-1">
                      {q.options.map((o, oi) => (
                        <label key={oi} className="flex items-center gap-2 text-sm cursor-pointer">
                          <input type="radio" name={q.id} checked={responses.find((r) => r.question_id === q.id)?.answer === String.fromCharCode(65 + oi)} onChange={() => setAns(q.id, String.fromCharCode(65 + oi))} />
                          {String.fromCharCode(65 + oi)}. {o}
                        </label>
                      ))}
                    </div>
                  )}
                  {q.type === "True/False" && (
                    <div className="flex gap-2">
                      {["True", "False"].map((v) => <button key={v} onClick={() => setAns(q.id, v)} className={`px-3 py-1 text-xs rounded-md border ${responses.find((r) => r.question_id === q.id)?.answer === v ? "bg-indigo-500 text-white border-indigo-500" : "bg-white border-slate-200"}`}>{v}</button>)}
                    </div>
                  )}
                  {q.type === "Yes/No" && (
                    <div className="flex gap-2">
                      {["Yes", "No"].map((v) => <button key={v} onClick={() => setAns(q.id, v)} className={`px-3 py-1 text-xs rounded-md border ${responses.find((r) => r.question_id === q.id)?.answer === v ? "bg-indigo-500 text-white border-indigo-500" : "bg-white border-slate-200"}`}>{v}</button>)}
                    </div>
                  )}
                  {(q.type === "Short Answer" || q.type === "Numeric") && (
                    <Input onChange={(e) => setAns(q.id, e.target.value)} />
                  )}
                </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => { if (confirm("Submit exam? You cannot modify answers after submission.")) handleSubmit(); }}>Submit Exam</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}