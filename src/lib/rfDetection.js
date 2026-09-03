import { base44 } from "@/api/base44Client";
import { logAudit, notifyUser } from "@/lib/qms";

/**
 * Auto-detect Repeated Failure cases from completed evaluations.
 * Runs on RF page load and after evaluation submission.
 * Fetches its own data so it doesn't depend on component state.
 */
export async function autoDetectRF() {
  try {
    const periodMonths = 4;
    const since = new Date();
    since.setMonth(since.getMonth() - periodMonths);

    const [allEvals, existingCases] = await Promise.all([
      base44.entities.Evaluation.list("-created_date", 500),
      base44.entities.RFCase.list("-created_date", 200),
    ]);

    const completedEvals = (allEvals || []).filter(
      (e) => e && e.status === "completed" && new Date(e.created_date) >= since && e.agent_id
    );

    // Group by agent_id
    const byAgent = {};
    completedEvals.forEach((e) => {
      byAgent[e.agent_id] = byAgent[e.agent_id] || {
        agent_id: e.agent_id,
        agent_name: e.agent_name,
        employee_code: e.employee_code,
        project_id: e.project_id,
        project_name: e.project_name,
        lob_id: e.lob_id,
        lob_name: e.lob_name,
        customerCritical: [],
        businessCritical: [],
        complianceCritical: [],
        nonCritical: [],
      };
      if (e.has_customer_critical) byAgent[e.agent_id].customerCritical.push(e);
      if (e.has_business_critical) byAgent[e.agent_id].businessCritical.push(e);
      if (e.has_compliance_error) byAgent[e.agent_id].complianceCritical.push(e);
      if (e.non_critical_error_count >= 4) byAgent[e.agent_id].nonCritical.push(e);
    });

    const created = [];
    for (const ag of Object.values(byAgent)) {
      // Detection rules (within 4 months):
      // 1+ Customer Critical, 1+ Business Critical, 1+ Compliance Critical,
      // 1+ combination of all critical, or 4+ Non-Critical errors
      const triggers =
        ag.customerCritical.length >= 1 ||
        ag.businessCritical.length >= 1 ||
        ag.complianceCritical.length >= 1 ||
        ag.nonCritical.length >= 1;

      if (!triggers) continue;

      // Skip if there's already an active (non-closed) RF case for this agent
      const existing = (existingCases || []).find(
        (c) => c.agent_id === ag.agent_id && c.status !== "Closed" && c.current_stage !== "closed"
      );
      if (existing) continue;

      const triggering = [
        ...ag.customerCritical,
        ...ag.businessCritical,
        ...ag.complianceCritical,
        ...ag.nonCritical,
      ];
      const errorTypes = [];
      if (ag.customerCritical.length) errorTypes.push("customer_critical");
      if (ag.businessCritical.length) errorTypes.push("business_critical");
      if (ag.complianceCritical.length) errorTypes.push("compliance_critical");
      if (ag.nonCritical.length) errorTypes.push("non_critical");

      const rf = await base44.entities.RFCase.create({
        agent_id: ag.agent_id,
        agent_name: ag.agent_name,
        employee_code: ag.employee_code,
        level: 1,
        trigger_date: new Date().toISOString(),
        triggering_evaluations: triggering.map((e) => e.id),
        triggering_case_ids: triggering.map((e) => e.case_id),
        triggering_error_types: errorTypes,
        project_id: ag.project_id,
        project_name: ag.project_name,
        lob_id: ag.lob_id,
        lob_name: ag.lob_name,
        queue_status: "removed_from_queue",
        status: "Detected",
        current_stage: "detected",
        workflow_history: [{ step: "RF Detected", date: new Date().toISOString(), by: "System" }],
      });
      await logAudit({ action: "RF created (auto)", module: "Repeated Failure", record_id: rf.id });
      created.push(rf);

      // Notify quality coaches and OTLs
      try {
        const qcs = await base44.entities.UserProfile.filter({ role: "Quality Coach", status: "active" });
        const otls = await base44.entities.UserProfile.filter({ role: "Operation Team Leader", status: "active" });
        for (const u of [...qcs, ...otls]) {
          await notifyUser(
            u.user_id,
            "Repeated Failure Detected",
            `Agent ${ag.agent_name} entered the Repeated Failure Process.`,
            "rf",
            rf.id,
            "RFCase",
            true
          );
        }
      } catch (e) {
        // notifications are best-effort
      }
    }

    return { created: created.length, cases: created };
  } catch (err) {
    console.warn("RF auto-detect error:", err?.message || err);
    return { created: 0, cases: [], error: err?.message || String(err) };
  }
}