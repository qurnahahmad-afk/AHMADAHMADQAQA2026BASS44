import React from "react";
import { AlertTriangle, GraduationCap, FileCheck, Clock, ClipboardCheck, Award, XCircle, CheckCircle2 } from "lucide-react";

const STAGES = [
  { key: "detected", label: "RF Detected", icon: AlertTriangle, color: "amber" },
  { key: "coaching_pending", label: "Coaching", icon: GraduationCap, color: "indigo" },
  { key: "coaching_completed", label: "Coaching Done", icon: GraduationCap, color: "indigo" },
  { key: "assessment_pending", label: "Assessment", icon: FileCheck, color: "purple" },
  { key: "assessment_submitted", label: "Assessment Submitted", icon: FileCheck, color: "purple" },
  { key: "assessment_passed", label: "Assessment Passed", icon: CheckCircle2, color: "emerald" },
  { key: "assessment_failed", label: "Assessment Failed", icon: XCircle, color: "rose" },
  { key: "eval_request_pending", label: "Eval Requested", icon: Clock, color: "amber" },
  { key: "eval_request_waiting", label: "Eval Waiting (24h)", icon: Clock, color: "amber" },
  { key: "eval_in_progress", label: "Evaluation", icon: ClipboardCheck, color: "blue" },
  { key: "eval_passed", label: "Eval Passed", icon: CheckCircle2, color: "emerald" },
  { key: "eval_failed", label: "Eval Failed", icon: XCircle, color: "rose" },
  { key: "training_shadowing_created", label: "Training Created", icon: Award, color: "slate" },
  { key: "training_shadowing_active", label: "Training Active", icon: Award, color: "orange" },
  { key: "closed", label: "Closed", icon: CheckCircle2, color: "emerald" },
];

const ORDER = [
  "detected",
  "coaching_pending",
  "coaching_completed",
  "assessment_pending",
  "assessment_submitted",
  "assessment_passed",
  "eval_request_pending",
  "eval_request_waiting",
  "eval_in_progress",
  "eval_passed",
  "training_shadowing_created",
  "training_shadowing_active",
  "closed",
];

export default function RFStageIndicator({ currentStage, failedStage }) {
  const currentIdx = ORDER.indexOf(currentStage);
  const failedIdx = failedStage ? ORDER.indexOf(failedStage) : -1;

  const visibleStages = STAGES.filter((s) => ORDER.indexOf(s.key) <= Math.max(currentIdx, failedIdx));

  const colorMap = {
    amber: "bg-amber-100 text-amber-700 border-amber-300",
    indigo: "bg-indigo-100 text-indigo-700 border-indigo-300",
    purple: "bg-purple-100 text-purple-700 border-purple-300",
    emerald: "bg-emerald-100 text-emerald-700 border-emerald-300",
    rose: "bg-rose-100 text-rose-700 border-rose-300",
    blue: "bg-blue-100 text-blue-700 border-blue-300",
    slate: "bg-slate-100 text-slate-600 border-slate-300",
    orange: "bg-orange-100 text-orange-700 border-orange-300",
  };

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-2">
      {visibleStages.map((s, i) => {
        const Icon = s.icon;
        const isCurrent = s.key === currentStage;
        const isDone = i < currentIdx && i !== failedIdx;
        const isFailed = s.key === failedStage;
        return (
          <React.Fragment key={s.key}>
            {i > 0 && <div className={`h-0.5 w-4 ${isDone ? "bg-emerald-400" : "bg-slate-200"}`} />}
            <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap ${isCurrent ? colorMap[s.color] + " ring-2 ring-offset-1 ring-" + s.color + "-300" : isFailed ? "bg-rose-50 text-rose-600 border-rose-200" : isDone ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-slate-50 text-slate-400 border-slate-200"}`}>
              <Icon size={12} />
              {s.label}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}