// Base44 Client with Supabase Auth + LocalStorage Data Engine
// Auth, UserProfile, Role, and AuditLog use Supabase.
// All other entities (Project, LOB, Evaluation, etc.) use localStorage.
import { appParams } from '@/lib/app-params';
import { parseScorecardExcel } from '@/lib/scorecardParser';
import { supabase, USER_MANAGEMENT_URL } from '@/lib/supabaseClient';

const isBrowser = typeof window !== 'undefined';
const uploadedFiles = new Map();

const defaultStructure = {
  form_name: "Malomatia QA Scorecard",
  scoring: { basePass: 100, baseFail: 30, softskillPenalty: 5, softskillFailThreshold: 4 },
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
      name: "Softskills", weight: 0, critical: false,
      attributes: [
        { id: "call_opening_closure", name: "Call Opening/ Closure", type: "yes_no", critical: "non_critical", weight: 1, definition: "Agent should be ready to take the call. Headset and mic should be always in place. Agent should be seated in a quite area where he shouldn't be distracted. The call should be answered within 5 seconds." },
        { id: "choice_of_words", name: "Choice of words / Avoid Slang / Technical Terms/ Customer name", type: "yes_no", critical: "non_critical", weight: 1, definition: "Using any slang word like ( Ok, yea, Nop, Wanna , Gonna) or Jargons like internal words ( WWD,FD, etc.) is not allowed" },
        { id: "tone_of_voice", name: "Tone of voice", type: "yes_no", critical: "non_critical", weight: 1, definition: "Agent tone of voice should be smiley and match the customer tone of voice, sleepy/negative/ monotonous tone of voice will" },
        { id: "showing_empathy", name: "Showing Empathy / handling objection", type: "yes_no", critical: "non_critical", weight: 1, definition: "Building rapport must be done by using smiley tone of voice showing empathy/ good response should be done immediately by apologizing to the customer when needed or reflect his emotions" },
        { id: "active_listening", name: "Active listening - interrupting", type: "yes_no", critical: "non_critical", weight: 1, definition: "Agent should wait for the customer to complete his sentence without interoution or asking the customer to stop talking in order for him to speak" },
        { id: "hold", name: "Hold", type: "yes_no", critical: "non_critical", weight: 1, definition: "the Hold script should be used for placing the call on hold and it should not exceed 2 mins per hold ( May I place the call on hold for 2 mins in order to check more information for you )" },
      ],
    },
    {
      name: "Customer Critical", weight: 0, critical: true,
      attributes: [
        { id: "ticket_escalation_status", name: "Ticket Escalation and Status", type: "yes_no", critical: "customer_critical", weight: 1, definition: "Correct escalation needs to be done, as per the scenario to the relevant team with all the correct details. In case if issue needs to be raised agent should raise it to the concerned team" },
        { id: "customer_profile", name: "Customer Profile/ required data/ creating a ticket", type: "yes_no", critical: "customer_critical", weight: 1, definition: "Agent need to confirm the phone number or order number in order to verfiy customer profile" },
        { id: "transfer_process", name: "Transfer Process", type: "yes_no", critical: "customer_critical", weight: 1, definition: "in case required , call should be transferred warmly where the agent need to inform the BO agent or team leader about the customer problem then need to provide the customer with name of the person who will take over the call" },
        { id: "correct_info", name: "Correct information provided (Knowledge)", type: "yes_no", critical: "customer_critical", weight: 1, definition: "Agent should provide the customer with all the correct information related to his query" },
        { id: "missing_info", name: "Missing Information (Knowledge)", type: "yes_no", critical: "customer_critical", weight: 1, definition: "Agent should check the customer history and if the same case escalated before also collect from the customer any related information" },
        { id: "ticket_description", name: "Ticket description", type: "yes_no", critical: "customer_critical", weight: 1, definition: "Ticekt remarks should represent the issue of the customer with the clear action that needs to be taken" },
        { id: "professionalism", name: "Professionalism/Attitude", type: "yes_no", critical: "customer_critical", weight: 1, definition: "Any misbehavior showed by the agent( rudeness, Screaming , yelling or sarcasm ) is not allowed and will be falling under Zero tolerance policy" },
      ],
    },
    {
      name: "Business Critical", weight: 0, critical: true,
      attributes: [
        { id: "ticket_type_categorization", name: "Ticket Type and Categorization", type: "yes_no", critical: "business_critical", weight: 1, definition: "Ticket disposition must be correct with full notes" },
        { id: "control_call", name: "Control the call/ Comprehension /", type: "yes_no", critical: "business_critical", weight: 1, definition: "Agent to demonstrate control of the call by remaining professional and structured" },
        { id: "ticketing_tree", name: "Tickiting tree", type: "yes_no", critical: "business_critical", weight: 1, definition: "Ensure correct selection within the ticketing tree" },
      ],
    },
    {
      name: "Compliance Critical", weight: 0, critical: true,
      attributes: [
        { id: "compliance", name: "Compliance (Verification, Policy)", type: "yes_no", critical: "compliance", weight: 1, definition: "Verification of phone number/member ID/order number as per security policy" },
      ],
    },
  ],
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

const SEED_DATA = {
  Project: [
    { id: "proj_malomatia", name: "Malomatia Project", description: "Malomatia QA Program and Operations", status: "active", evaluation_form_id: "form_1", scoring_config: { base_pass: 100, base_fail: 30, softskill_penalty: 5, softskill_fail_threshold: 4 }, created_date: new Date(Date.now() - 35 * 86400000).toISOString() },
    { id: "proj_1", name: "Customer Support Global", description: "Tier 1 & Tier 2 customer care and digital omnichannel support", status: "active", evaluation_form_id: "form_1", scoring_config: { base_pass: 100, base_fail: 30, softskill_penalty: 5, softskill_fail_threshold: 4 }, created_date: new Date(Date.now() - 30 * 86400000).toISOString() },
    { id: "proj_2", name: "Billing & Escalations", description: "Customer billing disputes, payments and high priority escalations", status: "active", evaluation_form_id: "form_1", scoring_config: { base_pass: 100, base_fail: 30, softskill_penalty: 5, softskill_fail_threshold: 4 }, created_date: new Date(Date.now() - 20 * 86400000).toISOString() },
  ],
  LOB: [
    { id: "lob_malo_1", project_id: "proj_malomatia", name: "Voice Support", code: "VOICE", status: "active", evaluation_form_id: "form_1", created_date: new Date(Date.now() - 35 * 86400000).toISOString() },
    { id: "lob_malo_2", project_id: "proj_malomatia", name: "Ticketing & Back Office", code: "TICKET", status: "active", evaluation_form_id: "form_1", created_date: new Date(Date.now() - 35 * 86400000).toISOString() },
    { id: "lob_1", project_id: "proj_1", name: "Inbound Voice Support", code: "VOICE-IN", status: "active", evaluation_form_id: "form_1", created_date: new Date(Date.now() - 28 * 86400000).toISOString() },
    { id: "lob_2", project_id: "proj_1", name: "Omnichannel Digital Chat", code: "DIGITAL-CHAT", status: "active", evaluation_form_id: "form_1", created_date: new Date(Date.now() - 25 * 86400000).toISOString() },
    { id: "lob_3", project_id: "proj_2", name: "Payment Disputes & Refunds", code: "PAY-DISP", status: "active", evaluation_form_id: "form_1", created_date: new Date(Date.now() - 18 * 86400000).toISOString() },
  ],
  EvaluationForm: [
    { id: "form_1", name: "Malomatia QA Scorecard", status: "active", created_date: new Date(Date.now() - 30 * 86400000).toISOString() },
  ],
  EvaluationFormVersion: [
    { id: "ver_1", form_id: "form_1", version: "1.0", active: true, structure: defaultStructure, import_warnings: [], created_date: new Date(Date.now() - 30 * 86400000).toISOString() },
  ],
  Evaluation: [
    { id: "eval_1", agent_id: "usr_agent_1", agent_name: "Marcus Vance", evaluator_id: "usr_coach_1", evaluator_name: "Sarah Jenkins", project_id: "proj_1", lob_id: "lob_1", form_id: "form_1", form_version_id: "ver_1", overall_score: 95, status: "completed", is_failed: false, call_duration: "00:06:45", case_id: "CASE-88210", customer_critical_accuracy: 100, business_critical_accuracy: 100, compliance: 100, non_critical_accuracy: 90, feedback: "Great active listening, verified caller identity quickly. Slight hesitation on closing greeting.", created_date: new Date(Date.now() - 2 * 86400000).toISOString() },
    { id: "eval_2", agent_id: "usr_agent_2", agent_name: "Elena Rostova", evaluator_id: "usr_coach_1", evaluator_name: "Sarah Jenkins", project_id: "proj_1", lob_id: "lob_2", form_id: "form_1", form_version_id: "ver_1", overall_score: 100, status: "completed", is_failed: false, call_duration: "00:04:12", case_id: "CASE-88219", customer_critical_accuracy: 100, business_critical_accuracy: 100, compliance: 100, non_critical_accuracy: 100, feedback: "Flawless interaction, comprehensive resolution provided on first contact.", created_date: new Date(Date.now() - 1 * 86400000).toISOString() },
    { id: "eval_3", agent_id: "usr_agent_3", agent_name: "Tariq Al-Mansoor", evaluator_id: "usr_coach_1", evaluator_name: "Sarah Jenkins", project_id: "proj_2", lob_id: "lob_3", form_id: "form_1", form_version_id: "ver_1", overall_score: 85, status: "completed", is_failed: false, call_duration: "00:09:30", case_id: "CASE-88301", customer_critical_accuracy: 100, business_critical_accuracy: 100, compliance: 100, non_critical_accuracy: 70, feedback: "Needs improvement on hold procedures and polite wrap-up.", created_date: new Date(Date.now() - 4 * 86400000).toISOString() },
  ],
  Coaching: [
    { id: "coach_sess_1", agent_id: "usr_agent_3", agent_name: "Tariq Al-Mansoor", coach_id: "usr_coach_1", coach_name: "Sarah Jenkins", session_type: "1-on-1 Performance", status: "completed", topic: "Hold Time Etiquette and Customer Reassurance", action_plan: "Practice refreshers on 90-second hold check-in intervals.", created_date: new Date(Date.now() - 3 * 86400000).toISOString() },
  ],
  Notification: [
    { id: "notif_1", user_id: "usr_admin_1", title: "Welcome to QMaster QMS", message: "Quality Management System initialized and ready for evaluations.", read: false, urgent: false, created_date: new Date().toISOString() },
  ],
  SystemSetting: [
    { id: "sys_setting_1", key: "global", evaluation_edit_window_hours: 24, manager_edit_window_days: 20, non_critical_error_threshold: 4, enable_ai_analytics: true, enable_coaching_sla: true },
  ],
  Glossary: [
    { id: "g_1", term_key: "PROJECT", term_value: "Project" },
    { id: "g_2", term_key: "LOB", term_value: "Line of Business" },
    { id: "g_3", term_key: "EVALUATION", term_value: "Evaluation" },
    { id: "g_4", term_key: "COACHING", term_value: "Coaching" },
    { id: "g_5", term_key: "CALIBRATION", term_value: "Calibration" },
    { id: "g_6", term_key: "RF", term_value: "Repeated Failure" },
    { id: "g_7", term_key: "EXAM", term_value: "Monthly Exam" },
  ],
};

// ============================================================
// LocalStorage Entity Store (for non-auth entities)
// ============================================================
class LocalEntityStore {
  constructor(name) {
    this.name = name;
    this.storageKey = `qms_entity_${name}`;
  }

  _getItems() {
    if (isBrowser) {
      const stored = localStorage.getItem(this.storageKey);
      if (stored) {
        try {
          const items = JSON.parse(stored);
          if (this.name === "EvaluationFormVersion") {
            let modified = false;
            items.forEach((v) => {
              const attrs = (v.structure?.sections || []).reduce((sum, s) => sum + (s.attributes?.length || 0), 0);
              if (attrs === 0 || !v.structure?.sections?.[0]?.attributes?.[0]?.definition) {
                v.structure = JSON.parse(JSON.stringify(defaultStructure));
                modified = true;
              }
            });
            if (!items.some((v) => v.id === "ver_1")) {
              items.unshift({ id: "ver_1", form_id: "form_1", version: "1.0", active: true, structure: JSON.parse(JSON.stringify(defaultStructure)), import_warnings: [], created_date: new Date(Date.now() - 30 * 86400000).toISOString() });
              modified = true;
            }
            if (modified) localStorage.setItem(this.storageKey, JSON.stringify(items));
          } else if (this.name === "EvaluationForm") {
            let modified = false;
            if (!items.some((f) => f.id === "form_1")) {
              items.unshift({ id: "form_1", name: "Malomatia QA Scorecard", status: "active", created_date: new Date(Date.now() - 30 * 86400000).toISOString() });
              modified = true;
            }
            if (modified) localStorage.setItem(this.storageKey, JSON.stringify(items));
          } else if (this.name === "Project") {
            let modified = false;
            items.forEach((p) => { if (!p.evaluation_form_id) { p.evaluation_form_id = "form_1"; modified = true; } });
            if (!items.some((p) => (p.name || "").toLowerCase().includes("malomatia"))) {
              items.unshift({ id: "proj_malomatia", name: "Malomatia Project", description: "Malomatia QA Program and Operations", status: "active", evaluation_form_id: "form_1", scoring_config: { base_pass: 100, base_fail: 30, softskill_penalty: 5, softskill_fail_threshold: 4 }, created_date: new Date(Date.now() - 35 * 86400000).toISOString() });
              modified = true;
            }
            if (modified) localStorage.setItem(this.storageKey, JSON.stringify(items));
          } else if (this.name === "LOB") {
            let modified = false;
            items.forEach((l) => { if (!l.evaluation_form_id) { l.evaluation_form_id = "form_1"; modified = true; } });
            if (!items.some((l) => l.project_id === "proj_malomatia")) {
              items.unshift(
                { id: "lob_malo_1", project_id: "proj_malomatia", name: "Voice Support", code: "VOICE", status: "active", evaluation_form_id: "form_1", created_date: new Date(Date.now() - 35 * 86400000).toISOString() },
                { id: "lob_malo_2", project_id: "proj_malomatia", name: "Ticketing & Back Office", code: "TICKET", status: "active", evaluation_form_id: "form_1", created_date: new Date(Date.now() - 35 * 86400000).toISOString() }
              );
              modified = true;
            }
            if (modified) localStorage.setItem(this.storageKey, JSON.stringify(items));
          }
          return items;
        } catch (e) {
          console.warn("Storage parse failed for", this.name, e);
        }
      }
    }
    const defaults = SEED_DATA[this.name] ? JSON.parse(JSON.stringify(SEED_DATA[this.name])) : [];
    if (isBrowser) localStorage.setItem(this.storageKey, JSON.stringify(defaults));
    return defaults;
  }

  _saveItems(items) {
    if (isBrowser) localStorage.setItem(this.storageKey, JSON.stringify(items));
  }

  async list(sort, limit) {
    let items = [...this._getItems()];
    if (sort) {
      const isDesc = sort.startsWith('-');
      const key = isDesc ? sort.substring(1) : sort;
      items.sort((a, b) => { const valA = a[key] ?? ''; const valB = b[key] ?? ''; return isDesc ? (valB > valA ? 1 : -1) : (valA > valB ? 1 : -1); });
    }
    if (limit && Number(limit) > 0) items = items.slice(0, Number(limit));
    return items;
  }

  async filter(query = {}, sort, limit) {
    let items = this._getItems().filter(item => { for (const [k, v] of Object.entries(query)) { if (item[k] !== v) return false; } return true; });
    if (sort) {
      const isDesc = sort.startsWith('-');
      const key = isDesc ? sort.substring(1) : sort;
      items.sort((a, b) => { const valA = a[key] ?? ''; const valB = b[key] ?? ''; return isDesc ? (valB > valA ? 1 : -1) : (valA > valB ? 1 : -1); });
    }
    if (limit && Number(limit) > 0) items = items.slice(0, Number(limit));
    return items;
  }

  async get(id) {
    return this._getItems().find(i => i.id === id) || null;
  }

  async create(data) {
    const items = this._getItems();
    const id = data.id || `${this.name.toLowerCase()}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const now = new Date().toISOString();
    const newItem = { ...data, id, created_date: data.created_date || now, updated_date: now };
    items.unshift(newItem);
    this._saveItems(items);
    return newItem;
  }

  async update(id, data) {
    const items = this._getItems();
    const idx = items.findIndex(i => i.id === id);
    if (idx >= 0) { items[idx] = { ...items[idx], ...data, updated_date: new Date().toISOString() }; this._saveItems(items); return items[idx]; }
    return null;
  }

  async delete(id) {
    let items = this._getItems();
    items = items.filter(i => i.id !== id);
    this._saveItems(items);
    return { success: true };
  }

  async deleteMany(query = {}) {
    let items = this._getItems().filter(item => { for (const [k, v] of Object.entries(query)) { if (item[k] === v) return false; } return true; });
    this._saveItems(items);
    return { success: true };
  }

  async bulkCreate(itemsToCreate = []) {
    const items = this._getItems();
    const now = new Date().toISOString();
    const created = itemsToCreate.map(d => ({ ...d, id: d.id || `${this.name.toLowerCase()}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`, created_date: d.created_date || now, updated_date: now }));
    items.unshift(...created);
    this._saveItems(items);
    return created;
  }

  async bulkUpdate(updates = []) {
    const items = this._getItems();
    const map = new Map(items.map(i => [i.id, i]));
    for (const update of updates) { if (update.id && map.has(update.id)) { Object.assign(map.get(update.id), update, { updated_date: new Date().toISOString() }); } }
    this._saveItems(Array.from(map.values()));
    return updates;
  }
}

// ============================================================
// Supabase Entity Store (for auth-related entities)
// ============================================================
const SUPABASE_TABLE_MAP = {
  UserProfile: "user_profiles",
  Role: "roles",
  AuditLog: "audit_logs",
};

class SupabaseEntityStore {
  constructor(name) {
    this.name = name;
    this.table = SUPABASE_TABLE_MAP[name];
  }

  async list(sort, limit) {
    let query = supabase.from(this.table).select("*");
    if (sort) {
      const isDesc = sort.startsWith("-");
      const key = isDesc ? sort.substring(1) : sort;
      query = query.order(key, { ascending: !isDesc });
    } else {
      query = query.order("created_date", { ascending: false });
    }
    if (limit && Number(limit) > 0) query = query.limit(Number(limit));
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async filter(queryObj = {}, sort, limit) {
    let q = supabase.from(this.table).select("*");
    for (const [k, v] of Object.entries(queryObj)) {
      q = q.eq(k, v);
    }
    if (sort) {
      const isDesc = sort.startsWith("-");
      const key = isDesc ? sort.substring(1) : sort;
      q = q.order(key, { ascending: !isDesc });
    } else {
      q = q.order("created_date", { ascending: false });
    }
    if (limit && Number(limit) > 0) q = q.limit(Number(limit));
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  }

  async get(id) {
    const { data, error } = await supabase.from(this.table).select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async create(data) {
    const { data: created, error } = await supabase.from(this.table).insert(data).select().maybeSingle();
    if (error) throw error;
    return created;
  }

  async update(id, data) {
    const { data: updated, error } = await supabase.from(this.table).update(data).eq("id", id).select().maybeSingle();
    if (error) throw error;
    return updated;
  }

  async delete(id) {
    const { error } = await supabase.from(this.table).delete().eq("id", id);
    if (error) throw error;
    return { success: true };
  }

  async deleteMany(queryObj = {}) {
    let q = supabase.from(this.table).delete();
    for (const [k, v] of Object.entries(queryObj)) {
      q = q.eq(k, v);
    }
    const { error } = await q;
    if (error) throw error;
    return { success: true };
  }

  async bulkCreate(itemsToCreate = []) {
    const { data, error } = await supabase.from(this.table).insert(itemsToCreate).select();
    if (error) throw error;
    return data || [];
  }

  async bulkUpdate(updates = []) {
    const results = [];
    for (const update of updates) {
      if (update.id) {
        const { data, error } = await supabase.from(this.table).update(update).eq("id", update.id).select().maybeSingle();
        if (!error && data) results.push(data);
      }
    }
    return results;
  }
}

// ============================================================
// Entity Proxy: routes to Supabase or localStorage
// ============================================================
const entityStores = {};
const getEntityStore = (name) => {
  if (!entityStores[name]) {
    if (SUPABASE_TABLE_MAP[name]) {
      entityStores[name] = new SupabaseEntityStore(name);
    } else {
      entityStores[name] = new LocalEntityStore(name);
    }
  }
  return entityStores[name];
};

const entitiesProxy = new Proxy({}, {
  get: (_, prop) => getEntityStore(prop),
});

// ============================================================
// Auth (Supabase-backed)
// ============================================================
export const base44 = {
  auth: {
    me: async () => {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) throw { status: 401, message: "Not authenticated" };

      // Fetch the user's profile from user_profiles table
      const { data: profile, error: profileError } = await supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;
      if (!profile) throw { status: 403, message: "User profile not found" };

      // Check if user is active
      if (profile.status === "inactive") {
        await supabase.auth.signOut();
        throw { status: 403, message: "Account is inactive" };
      }

      return {
        id: user.id,
        email: user.email,
        full_name: profile.full_name,
        role: profile.role,
        first_name: profile.first_name,
        last_name: profile.last_name,
        force_password_change: profile.force_password_change,
        profile,
      };
    },

    loginViaEmailPassword: async (email, password) => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;

      const user = data.user;
      // Fetch profile to check status
      const { data: profile } = await supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (profile && profile.status === "inactive") {
        await supabase.auth.signOut();
        throw { message: "Your account has been deactivated. Please contact an administrator." };
      }

      // Update last_login
      if (profile) {
        await supabase.from("user_profiles").update({ last_login: new Date().toISOString() }).eq("id", profile.id);
      }

      return {
        id: user.id,
        email: user.email,
        full_name: profile?.full_name || user.email,
        role: profile?.role || "Agent",
        force_password_change: profile?.force_password_change ?? false,
        profile,
      };
    },

    setUserPassword: async (email, newPassword) => {
      // This is called from the edge function for admin resets
      // For self-service password change, use changeOwnPassword
      return true;
    },

    getUserPassword: async () => null,

    changeOwnPassword: async (newPassword) => {
      const { data, error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      // Clear force_password_change flag
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("user_profiles").update({ force_password_change: false }).eq("user_id", user.id);
      }
      return data;
    },

    loginWithProvider: async (provider, returnTo = "/") => {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: provider,
        options: { redirectTo: window.location.origin + returnTo },
      });
      if (error) throw error;
      return data;
    },

    logout: async (returnTo) => {
      await supabase.auth.signOut();
      if (returnTo) window.location.href = returnTo;
      return true;
    },

    redirectToLogin: (returnTo) => {
      if (isBrowser) {
        window.location.href = "/login" + (returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "");
      }
    },

    register: async (userData) => {
      // Self-registration is disabled — admins create all users
      throw { message: "Self-registration is disabled. Please contact an administrator to create an account." };
    },

    forgotPassword: async (email) => {
      const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/reset-password",
      });
      if (error) throw error;
      return { success: true };
    },

    resetPassword: async ({ email, newPassword }) => {
      // This is used when the user clicks the reset link
      const { data, error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      return { success: true };
    },

    getSession: async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      return data;
    },

    onAuthStateChange: (callback) => {
      return supabase.auth.onAuthStateChange(callback);
    },
  },
  entities: entitiesProxy,
  integrations: {
    Core: {
      UploadFile: async ({ file }) => {
        const url = isBrowser && file instanceof Blob ? URL.createObjectURL(file) : `https://example.com/file/${Date.now()}`;
        if (file) uploadedFiles.set(url, file);
        return { file_url: url };
      },
    },
  },
  functions: {
    invoke: async (name, args) => {
      if (name === "extractScorecardUpload") {
        let fileObj = args?.file;
        if (!fileObj && args?.file_url && uploadedFiles.has(args.file_url)) {
          fileObj = uploadedFiles.get(args.file_url);
        }
        if (fileObj) {
          try {
            const parsed = await parseScorecardExcel(fileObj);
            return { data: { output: parsed }, output: parsed, structure: parsed, form_name: parsed.form_name };
          } catch (e) {
            console.error("Scorecard parse error:", e);
          }
        }
        if (args?.file_url && typeof fetch === "function") {
          try {
            const resp = await fetch(args.file_url);
            const ab = await resp.arrayBuffer();
            const parsed = await parseScorecardExcel(ab);
            return { data: { output: parsed }, output: parsed, structure: parsed, form_name: parsed.form_name };
          } catch (e) {
            console.error("Scorecard fetch parse error:", e);
          }
        }
        return { data: { output: defaultStructure }, output: defaultStructure, structure: defaultStructure, form_name: "Imported Scorecard" };
      }
      if (name === "extractUsersUpload") {
        return {
          users: [
            { full_name: "Demo Agent 1", email: "agent1@example.com", role: "Agent", status: "active" },
            { full_name: "Demo Coach 1", email: "coach1@example.com", role: "Quality Coach", status: "active" },
          ],
        };
      }
      return { status: "ok" };
    },
  },
  users: {
    inviteUser: async (email, role) => {
      // No longer used — user creation goes through the edge function
      return { id: `usr_${Date.now()}`, email, role };
    },
  },
  // Edge function helper for admin user management
  adminApi: {
    call: async (body) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw { message: "Not authenticated" };

      const response = await fetch(USER_MANAGEMENT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(body),
      });

      const result = await response.json();
      if (!response.ok) {
        throw { message: result.error || "Request failed", status: response.status };
      }
      return result;
    },
    createUser: async (userData) => {
      return base44.adminApi.call({ action: "create_user", ...userData });
    },
    updateUser: async (userData) => {
      return base44.adminApi.call({ action: "update_user", ...userData });
    },
    resetPassword: async (user_id, new_password) => {
      return base44.adminApi.call({ action: "reset_password", user_id, new_password });
    },
    toggleStatus: async (profile_id, status) => {
      return base44.adminApi.call({ action: "toggle_status", profile_id, status });
    },
    deleteUser: async (profile_id) => {
      return base44.adminApi.call({ action: "delete_user", profile_id });
    },
    forcePasswordChange: async (profile_id, force) => {
      return base44.adminApi.call({ action: "force_password_change", profile_id, force });
    },
    generateEmail: async (first_name, last_name) => {
      return base44.adminApi.call({ action: "generate_email", first_name, last_name });
    },
  },
};
