import { base44 } from "@/api/base44Client";

// ---- Roles ----
export const ROLES = [
  "Agent",
  "Quality Coach",
  "Operation Team Leader",
  "Quality Expert",
  "Supervisor",
  "Manager",
  "Administrator",
];

// ---- Permissions (grouped) ----
export const PERMISSION_GROUPS = {
  Users: ["View Users", "Create User", "Edit User", "Activate User", "Deactivate User", "Reset Password", "Upload Users", "Export Users", "Manage Users"],
  Projects: ["View Projects", "Create Project", "Edit Project", "Delete Project", "Assign Projects", "View All Projects"],
  Evaluations: ["View Evaluations", "Create Evaluation", "Edit Evaluation", "Delete Evaluation", "Export Evaluations", "View Evaluation Audit"],
  Coaching: ["View Coaching", "Create Coaching", "Conduct Coaching", "Edit Coaching", "Complete Coaching", "View Coaching SLA", "Export Coaching"],
  Calibration: ["View Calibration", "Create Calibration", "Conduct Calibration", "Re-Calibrate", "Export Calibration"],
  "Repeated Failure": ["View RF", "Create RF", "Remove Agent from Queue", "Conduct RF Coaching", "Conduct RF Assessment", "Conduct Training", "Conduct Shadowing", "Escalate RF", "Manager Decision", "Return Agent to Queue", "Export RF"],
  Exams: ["View Exams", "Create Exam", "Edit Exam", "Delete Exam", "Publish Exam", "Assign Exam", "View Exam Results", "Grade Exam", "Create Retest", "Export Exams", "Manage Exam Settings"],
  "Sample Size": ["View Sample Size", "Create Sample Size", "Edit Sample Size", "Delete Sample Size", "Confirm Sample Size", "Upload Transactions", "Run Randomization", "Assign Transactions", "View Program Randomization"],
  Reports: ["View Reports", "Create Reports", "Edit Reports", "Delete Reports", "Export Reports"],
  "AI Analytics": ["View AI Analytics", "Run AI Analysis", "Export AI Analysis"],
  Administration: ["Manage Roles", "Manage Permissions", "Manage Targets", "Manage Glossary", "Manage RF Rules", "Manage System Settings", "Manage System Customization", "Manage Data Clearance", "View Audit Logs", "Export Audit Logs", "Apply System Changes", "Rollback System Changes"],
};

export const ALL_PERMISSIONS = Object.values(PERMISSION_GROUPS).flat();

// Default permissions per role (based on system experience).
// Used when a user has no custom permissions set (empty array).
export const DEFAULT_ROLE_PERMISSIONS = {
  Agent: [],
  "Quality Coach": [
    "View Evaluations", "Create Evaluation", "Edit Evaluation", "Export Evaluations",
    "View Coaching", "Create Coaching", "Conduct Coaching", "Edit Coaching", "Complete Coaching", "View Coaching SLA", "Export Coaching",
    "View Calibration", "Conduct Calibration",
    "View RF", "Conduct RF Coaching", "Conduct RF Assessment",
    "View Sample Size", "View Program Randomization",
    "View Reports", "Export Reports",
    "View AI Analytics", "Run AI Analysis",
  ],
  "Operation Team Leader": [
    "View Evaluations", "Export Evaluations",
    "View Coaching", "Conduct Coaching", "View Coaching SLA",
    "View RF", "Conduct RF Coaching",
    "View Program Randomization",
    "View Reports",
  ],
  "Quality Expert": [
    "View Evaluations", "Create Evaluation", "Edit Evaluation", "Export Evaluations", "View Evaluation Audit",
    "View Coaching", "Create Coaching", "Conduct Coaching", "Edit Coaching", "Complete Coaching", "View Coaching SLA", "Export Coaching",
    "View Calibration", "Create Calibration", "Conduct Calibration", "Re-Calibrate", "Export Calibration",
    "View RF", "Conduct RF Coaching", "Conduct RF Assessment", "Conduct Training", "Conduct Shadowing",
    "View Exams", "Create Exam", "Edit Exam", "Publish Exam", "Assign Exam", "View Exam Results", "Grade Exam", "Export Exams",
    "View Sample Size", "Create Sample Size", "Confirm Sample Size", "Upload Transactions", "Run Randomization", "Assign Transactions", "View Program Randomization",
    "View Reports", "Create Reports", "Export Reports",
    "View AI Analytics", "Run AI Analysis", "Export AI Analysis",
  ],
  Supervisor: [
    "View Evaluations", "Export Evaluations",
    "View Coaching", "View Coaching SLA", "Export Coaching",
    "View Calibration",
    "View RF",
    "View Exams", "View Exam Results",
    "View Program Randomization",
    "View Reports", "Export Reports",
  ],
  Manager: [
    "View Users", "Export Users",
    "View Projects", "View All Projects",
    "View Evaluations", "Create Evaluation", "Edit Evaluation", "Export Evaluations", "View Evaluation Audit",
    "View Coaching", "Create Coaching", "Conduct Coaching", "Edit Coaching", "Complete Coaching", "View Coaching SLA", "Export Coaching",
    "View Calibration", "Create Calibration", "Conduct Calibration", "Export Calibration",
    "View RF", "Remove Agent from Queue", "Return Agent to Queue", "Manager Decision", "Export RF",
    "View Exams", "View Exam Results", "Export Exams",
    "View Sample Size", "Create Sample Size", "Confirm Sample Size", "Upload Transactions", "Run Randomization", "Assign Transactions", "View Program Randomization",
    "View Reports", "Create Reports", "Export Reports",
    "View AI Analytics", "Run AI Analysis", "Export AI Analysis",
    "View Audit Logs",
  ],
  Administrator: ALL_PERMISSIONS,
};

export function getDefaultPermissions(role) {
  return DEFAULT_ROLE_PERMISSIONS[role] || [];
}

export function hasPermission(profile, perm) {
  if (!profile) return false;
  if (profile.role === "Administrator") return true;
  const custom = profile.permissions || [];
  if (custom.length > 0) return custom.includes(perm);
  // Fall back to default role permissions when no custom permissions are set
  return (DEFAULT_ROLE_PERMISSIONS[profile.role] || []).includes(perm);
}

export function hasAnyPermission(profile, perms) {
  return perms.some((p) => hasPermission(profile, p));
}

// ---- Default scorecard structure: Malomatia QA Scorecard (formula-based) ----
// Mirrors the Excel scorecard (Malomatia_Form-Program): 4 categories, Yes/No items,
// non-scorable metadata, and formula-driven scoring (base 100/30, softskill penalty).
export function defaultScorecardStructure() {
  return {
    form_name: "Malomatia QA Scorecard",
    scoring: {
      basePass: 100,
      baseFail: 30,
      softskillPenalty: 5,
      softskillFailThreshold: 4,
    },
    // Excel formulas (R28, R52, R53) translated to readable expressions
    formulas: {
      baseScore: "IF(criticalFailures = 0, 100, 30)",
      callScore: "MAX(0, baseScore - softskillPenalty * softskillErrors)",
      passFail: "IF(criticalFailures >= 1, Failed, IF(softskillErrors >= softskillFailThreshold, Failed, Pass))",
    },
    header_fields: [
      { id: "transaction_date", name: "Transaction Date", type: "date", required: true },
      { id: "call_duration", name: "Call Duration (HH:MM:SS)", type: "text", required: true },
      { id: "monitoring_type", name: "Monitoring Type", type: "text", required: true },
    ],
    sections: [
      {
        name: "Softskills",
        weight: 0,
        critical: false,
        attributes: [
          {
            id: "call_opening_closure",
            name: "Call Opening/ Closure",
            type: "yes_no",
            critical: "non_critical",
            weight: 1,
            definition: "Agent should be ready to take the call. Headset and mic should be always in place. Agent should be seated in a quite area where he shouldn’t be distracted. The call should be answered within 5 seconds.",
          },
          {
            id: "choice_of_words",
            name: "Choice of words / Avoid Slang / Technical Terms/ Customer name",
            type: "yes_no",
            critical: "non_critical",
            weight: 1,
            definition: "Using any slang word like ( Ok, yea, Nop, Wanna , Gonna) or Jargons like internal words ( WWD,FD, etc.) is not allowed",
          },
          {
            id: "tone_of_voice",
            name: "Tone of voice",
            type: "yes_no",
            critical: "non_critical",
            weight: 1,
            definition: "Agent tone of voice should be smiley and match the customer tone of voice, sleepy/negative/ monotonous tone of voice will",
          },
          {
            id: "showing_empathy",
            name: "Showing Empathy / handling objection",
            type: "yes_no",
            critical: "non_critical",
            weight: 1,
            definition: "Building rapport must be done by using smiley tone of voice showing empathy/ good response should be done immediately by apologizing to the customer when needed or reflect his emotions",
          },
          {
            id: "active_listening",
            name: "Active listening - interrupting",
            type: "yes_no",
            critical: "non_critical",
            weight: 1,
            definition: "Agent should wait for the customer to complete his sentence without interoution or asking the customer to stop talking in order for him to speak",
          },
          {
            id: "hold",
            name: "Hold",
            type: "yes_no",
            critical: "non_critical",
            weight: 1,
            definition: "the Hold script should be used for placing the call on hold and it should not exceed 2 mins per hold ( May I place the call on hold for 2 mins in order to check more information for you )",
          },
        ],
      },
      {
        name: "Customer Critical",
        weight: 0,
        critical: true,
        attributes: [
          {
            id: "ticket_escalation_status",
            name: "Ticket Escalation and Status",
            type: "yes_no",
            critical: "customer_critical",
            weight: 1,
            definition: "Correct escalation needs to be done, as per the scenario to the relevant team with all the correct details. In case if issue needs to be raised agent should raise it to the concerned team",
          },
          {
            id: "customer_profile",
            name: "Customer Profile/ required data/ creating a ticket",
            type: "yes_no",
            critical: "customer_critical",
            weight: 1,
            definition: "Agent need to confirm the phone number or order number in order to verfiy customer profile",
          },
          {
            id: "transfer_process",
            name: "Transfer Process",
            type: "yes_no",
            critical: "customer_critical",
            weight: 1,
            definition: "in case required , call should be transferred warmly where the agent need to inform the BO agent or team leader about the customer problem then need to provide the customer with name of the person who will take over the call",
          },
          {
            id: "correct_info",
            name: "Correct information provided (Knowledge)",
            type: "yes_no",
            critical: "customer_critical",
            weight: 1,
            definition: "Agent should provide the customer with all the correct information related to his query",
          },
          {
            id: "missing_info",
            name: "Missing Information (Knowledge)",
            type: "yes_no",
            critical: "customer_critical",
            weight: 1,
            definition: "Agent should check the customer history and if the same case escalated before also collect from the customer any related information",
          },
          {
            id: "ticket_description",
            name: "Ticket description",
            type: "yes_no",
            critical: "customer_critical",
            weight: 1,
            definition: "Ticekt remarks should represent the issue of the customer with the clear action that needs to be taken",
          },
          {
            id: "professionalism",
            name: "Professionalism/Attitude",
            type: "yes_no",
            critical: "customer_critical",
            weight: 1,
            definition: "Any misbehavior showed by the agent( rudeness, Screaming , yelling or sarcasm ) is not allowed and will be falling under Zero tolerance policy",
          },
        ],
      },
      {
        name: "Business Critical",
        weight: 0,
        critical: true,
        attributes: [
          {
            id: "ticket_type_categorization",
            name: "Ticket Type and Categorization",
            type: "yes_no",
            critical: "business_critical",
            weight: 1,
            definition: "Ticket disposition must be correct with full notes",
          },
          {
            id: "control_call",
            name: "Control the call/ Comprehension /",
            type: "yes_no",
            critical: "business_critical",
            weight: 1,
            definition: "Agent to demonstrate control of the call by remaining professional and structured",
          },
          {
            id: "ticketing_tree",
            name: "Tickiting tree",
            type: "yes_no",
            critical: "business_critical",
            weight: 1,
            definition: "Ensure correct selection within the ticketing tree",
          },
        ],
      },
      {
        name: "Compliance Critical",
        weight: 0,
        critical: true,
        attributes: [
          {
            id: "compliance",
            name: "Compliance (Verification, Policy)",
            type: "yes_no",
            critical: "compliance",
            weight: 1,
            definition: "Verification of phone number/member ID/order number as per security policy",
          },
        ],
      },
    ],
    // Non-scorable tracking fields (R28–R51 in the Excel scorecard)
    metadata_fields: [
      { id: "core_issue_rca_l1", name: "Core Issue (RCA) L1", type: "text", scorable: false },
      { id: "core_issue_rca_l2", name: "Core Issue (RCA) L2", type: "text", scorable: false },
      { id: "core_issue_rca_l3", name: "Core Issue (RCA) L3", type: "text", scorable: false },
      { id: "service_mapping", name: "Agent follow the service mapping", type: "yes_no", scorable: false },
      { id: "service_mapping_reason_l1", name: "Not Follow service mapping Reason L1", type: "text", scorable: false },
      { id: "service_mapping_reason_l2", name: "Not Follow service mapping Reason L2", type: "text", scorable: false },
      { id: "fcr", name: "Solved Customer Issue (FCR)", type: "yes_no", scorable: false },
      { id: "fcr_reason_l1", name: "FCR Not Achieved Reason L1", type: "text", scorable: false },
      { id: "fcr_reason_l2", name: "FCR Not Achieved Reason L2", type: "text", scorable: false },
      { id: "fcr_reason_l3", name: "FCR Not Achieved Reason L3", type: "text", scorable: false },
      { id: "csat", name: "CSAT", type: "text", scorable: false },
      { id: "dsat", name: "DSAT", type: "yes_no", scorable: false },
      { id: "dsat_reason_l1", name: "DSAT reason L1", type: "text", scorable: false },
      { id: "dsat_reason_l2", name: "DSAT reason L2", type: "text", scorable: false },
      { id: "dsat_reason_l3", name: "DSAT reason L3", type: "text", scorable: false },
      { id: "valid_aht", name: "Valid AHT", type: "yes_no", scorable: false },
      { id: "long_aht_reason", name: "Long AHT Reason", type: "text", scorable: false },
      { id: "valid_hold", name: "Valid Hold", type: "yes_no", scorable: false },
      { id: "hold_reason", name: "Hold Reason", type: "text", scorable: false },
      { id: "repeated_interaction", name: "Repeated Interaction (last 2 days)", type: "yes_no", scorable: false },
      { id: "repeated_interaction_reason_l1", name: "Repeated Interaction Reason L1", type: "text", scorable: false },
      { id: "repeated_interaction_reason_l2", name: "Repeated Interaction Reason L2", type: "text", scorable: false },
      { id: "repeated_interaction_reason_l3", name: "Repeated Interaction Reason L3", type: "text", scorable: false },
      { id: "sub_type", name: "Sub-Type (Sub Classification)", type: "text", scorable: false },
      { id: "call_subcategory", name: "call subcategory logs/tickets", type: "text", scorable: false },
      { id: "ticket_type", name: "Ticket Type (manual)", type: "text", scorable: false },
    ],
    feedback_fields: [
      { id: "customer_verbatim_voc", name: "Customer Verbatim (VOC)", type: "text" },
      { id: "comment", name: "Comment", type: "text" },
      { id: "call_summary", name: "Call Summary", type: "text" },
      { id: "feedback_to_agent", name: "Feedback to Agent (Based on Core Issue)", type: "text" },
    ],
  };
}

// ---- Formula-based scoring engine (Malomatia QA Scorecard) ----
// Excel formulas translated:
//   baseScore  = IF(criticalFailures = 0, 100, 30)            // R28
//   callScore  = MAX(0, baseScore - 5 * softskillErrors)      // R52
//   passFail   = IF(criticalFailures >= 1, Failed,            // R53
//                   IF(softskillErrors >= 4, Failed, Pass))
export function calculateScores(responses, structure) {
  const respMap = {};
  (responses || []).forEach((r) => { respMap[r.attribute_id] = r; });

  const scoring = structure?.scoring || { basePass: 100, baseFail: 30, softskillPenalty: 5, softskillFailThreshold: 4 };
  const sections = structure?.sections || [];

  const cats = {
    customer_critical: { answered: 0, errors: 0, weightSum: 0, weightErrors: 0 },
    business_critical: { answered: 0, errors: 0, weightSum: 0, weightErrors: 0 },
    compliance: { answered: 0, errors: 0, weightSum: 0, weightErrors: 0 },
    non_critical: { answered: 0, errors: 0, weightSum: 0, weightErrors: 0 },
  };

  let softskillErrors = 0;
  let criticalFailures = 0;

  // Check if any attributes have explicit weights
  const hasWeights = sections.some((s) => (s.attributes || []).some((a) => (a.weight || 0) > 0));

  sections.forEach((sec) => {
    const attrs = sec.attributes || [];
    const active = [];
    let naWeight = 0;
    attrs.forEach((attr) => {
      const r = respMap[attr.id];
      if (!r) return;
      const value = r.value;
      if (value === null || value === undefined || value === "n/a") {
        // Collect N/A weight for redistribution within this section
        naWeight += attr.weight || 0;
      } else {
        active.push({ attr, value });
      }
    });
    const activeWeightSum = active.reduce((sum, { attr }) => sum + (attr.weight || 0), 0);
    active.forEach(({ attr, value }) => {
      const catKey = cats[attr.critical] ? attr.critical : "non_critical";
      cats[catKey].answered++;
      // Effective weight: redistribute N/A weight proportionally to active attributes
      let effectiveWeight;
      if (hasWeights && activeWeightSum > 0) {
        effectiveWeight = (attr.weight || 0) + (naWeight * (attr.weight || 0)) / activeWeightSum;
      } else {
        effectiveWeight = 1; // count-based: equal share
      }
      cats[catKey].weightSum += effectiveWeight;
      if (value === "no") {
        cats[catKey].errors++;
        cats[catKey].weightErrors += effectiveWeight;
        if (catKey === "non_critical") softskillErrors++;
        else criticalFailures++;
      }
    });
  });

  const baseScore = criticalFailures > 0 ? scoring.baseFail : scoring.basePass;
  const overall_score = Math.max(0, baseScore - scoring.softskillPenalty * softskillErrors);

  const pct = (c) => {
    if (c.weightSum > 0) {
      return Math.round(((c.weightSum - c.weightErrors) / c.weightSum) * 1000) / 10;
    }
    return c.answered > 0 ? Math.round(((c.answered - c.errors) / c.answered) * 1000) / 10 : 100;
  };

  return {
    overall_score,
    customer_critical_accuracy: pct(cats.customer_critical),
    business_critical_accuracy: pct(cats.business_critical),
    compliance: pct(cats.compliance),
    non_critical_accuracy: pct(cats.non_critical),
    non_critical_error_count: softskillErrors,
    has_customer_critical: cats.customer_critical.errors > 0,
    has_business_critical: cats.business_critical.errors > 0,
    has_compliance_error: cats.compliance.errors > 0,
  };
}

export function isEvaluationFailed(scores, settings) {
  const nonCriticalThreshold = Number(settings?.non_critical_error_threshold || 4);
  return (
    scores.has_customer_critical ||
    scores.has_business_critical ||
    scores.has_compliance_error ||
    scores.non_critical_error_count >= nonCriticalThreshold
  );
}

export function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return "00:00:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

// Edit window by role: Coach = 24h, Manager = 20 days, Administrator = anytime.
export function getEditWindowHours(role, settings) {
  if (role === "Administrator") return Infinity;
  if (role === "Manager") return Number(settings?.manager_edit_window_days || 20) * 24;
  return Number(settings?.evaluation_edit_window_hours || 24);
}

export function canEditEvaluation(profile, evaluation, settings) {
  const window = getEditWindowHours(profile?.role, settings);
  if (window === Infinity) return true;
  const completedAt = new Date(evaluation.end_time || evaluation.created_date);
  const hoursSince = (new Date() - completedAt) / 3600000;
  return hoursSince <= window;
}

export async function logAudit({ action, module, record_id, record_type, previous_value, new_value, reason }) {
  try {
    const me = await base44.auth.me();
    await base44.entities.AuditLog.create({
      user_id: me.id,
      user_name: me.full_name || me.email,
      user_role: me.role,
      action,
      module,
      record_id,
      record_type,
      previous_value: previous_value ? JSON.stringify(previous_value) : "",
      new_value: new_value ? JSON.stringify(new_value) : "",
      reason: reason || "",
      status: "success",
    });
  } catch (e) {
    // audit failure should not break main flow
    console.warn("audit log failed", e);
  }
}

export async function notifyUser(user_id, title, message, type, related_id, related_type, urgent) {
  try {
    await base44.entities.Notification.create({
      user_id, title, message, type, related_id, related_type,
      read: false, urgent: !!urgent,
    });
  } catch (e) {
    console.warn("notify failed", e);
  }
}