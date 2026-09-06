// Cascading dropdown option data for the evaluation scorecard metadata fields.
// Mirrors the enterprise RCA / Service Mapping / FCR / CSAT-DSAT / Repeated Interaction / AHT / Hold / Sub-Type hierarchy.

export const RCA_L1 = ["Controllable_Factor", "Uncontrollable_Factor"];

export const RCA_L2 = [
  "Knowledge", "Skill_Issue", "Communication", "Agent_Behavior",
  "CST_Behavior", "System_Issue", "Process_Limitation",
];

export const RCA_L3_BY_L2 = {
  Knowledge: [
    "Quality of information: Incomplete",
    "Quality of information: Incorrect",
    "Quality of information: Unclear",
    "Agent did not take the proper action/Correct Troubleshooting",
    "Agent did not offer additional options/Alternatives",
    "New KB Update (Clarify in Comment)",
    "Rare Case (NHs Only)",
    "Agent asked CST relevant questions/paraphrasing confirming CST issue",
  ],
  Skill_Issue: [
    "Didn't properly explain the background of the situation/Issue",
    "Poor Investigation/didn't Check history & effectively used systems and tools",
    "High Incoming Concurrency (Chat NHs Only)",
    "Lack of Concentration/Focus",
    "Active listening/Reading Understanding",
    "Invalid Silence gaps",
    "Invalid Hold time/Silence gap",
    "Follow-up Needed as per Process",
  ],
  Communication: [
    "Agent Didn't show Empathy",
    "Agent Wasn't Reassuring the CST",
    "Agent did not use a positive tone",
  ],
  Agent_Behavior: [
    "CSA Already Resigned",
    "Over-Promising on Purpose to Maintain High Scores",
    "Agent mistreating the customer [e.g., rudeness]",
    "Discipline/ Careless",
  ],
  CST_Behavior: [
    "Credit Seeker/Fraudulent",
    "CST not Happy with Correct resolution provided (Clarify in Comment)",
  ],
  System_Issue: [
    "Technical Issue with Headset (Clarify in Comment)",
    "Internet/System Outage (Clarify in Comment)",
  ],
  Process_Limitation: [
    "Wording on KB Misleading (Clarify in Comment)",
    "Case Not Clear on KB (Clarify in Comment)",
    "Process impacts customer experience (Clarify in Comment)",
  ],
};

export const SERVICE_MAPPING_L1 = ["Agent", "Technical", "Process"];
export const SERVICE_MAPPING_L2 = ["Agent_Behavior", "System_Issue", "Process_Limitation"];
export const SERVICE_MAPPING_L3_BY_L2 = {
  Agent_Behavior: [
    "Over-Promising on Purpose to Maintain High Scores",
    "Agent mistreating the customer [e.g., rudeness]",
    "Discipline/ Careless",
  ],
  System_Issue: [
    "Technical Issue with Headset (Clarify in Comment)",
    "Internet/System Outage (Clarify in Comment)",
  ],
  Process_Limitation: [
    "Process impacts customer experience (Clarify in Comment)",
  ],
};

export const FCR_L1 = ["Agent", "Process", "Customer", "Technical"];
export const FCR_L2 = [
  "Knowledge", "Skill_Issue", "Communication", "Agent_Behavior",
  "CST_Behavior", "System_Issue", "Process_Limitation",
];
export const FCR_L3_BY_L2 = {
  Knowledge: [
    "Quality of information: Incomplete",
    "Quality of information: Incorrect",
    "Quality of information: Unclear",
    "Agent did not take the proper action/Correct Troubleshooting",
    "Agent did not offer additional options/Alternatives",
  ],
  Communication: [
    "Agent Didn't show Empathy",
    "Agent Wasn't Reassuring the CST",
  ],
  Skill_Issue: [
    "Didn't properly explain the background of the situation/Issue",
    "Follow-up Needed as per Process",
  ],
  Agent_Behavior: [
    "Over-Promising on Purpose to Maintain High Scores",
    "Agent mistreating the customer [e.g., rudeness]",
    "Discipline/ Careless",
  ],
  CST_Behavior: [
    "Credit Seeker/Fraudulent",
    "CST not Happy with Correct resolution provided (Clarify in Comment)",
  ],
  System_Issue: [
    "Technical Issue with Headset (Clarify in Comment)",
    "Internet/System Outage (Clarify in Comment)",
  ],
  Process_Limitation: [
    "Process impacts customer experience (Clarify in Comment)",
  ],
};

export const CSAT_OPTIONS = ["1 (Critical)", "3 (Non Critical)", "5 (Normal)"];
export const DSAT_L1 = ["Agent", "Process", "Customer", "Technical"];
export const DSAT_L2 = [
  "Knowledge", "Skill_Issue", "Communication", "Agent_Behavior",
  "CST_Behavior", "System_Issue", "Process_Limitation",
];
export const DSAT_L3_BY_L2 = JSON.parse(JSON.stringify(RCA_L3_BY_L2));

export const REPEATED_INTERACTION_L1 = ["Agent", "Process", "Customer", "Technical"];
export const REPEATED_INTERACTION_L2 = [
  "Knowledge", "Skill_Issue", "Communication", "Agent_Behavior",
  "CST_Behavior", "System_Issue", "Process_Limitation",
];
export const REPEATED_INTERACTION_L3_BY_L2 = JSON.parse(JSON.stringify(RCA_L3_BY_L2));

export const AHT_REASONS = [
  "Exceed timeline on hold or mute",
  "Documenting CST Complaint",
  "Knowledge Gap (Clarify in Comment)",
  "Agent not Aware of AHT (NH only)",
  "System Outage (Clarify in Comment)",
  "Long Time to Close",
  "Double Chat (NH & Chat only)",
  "Agent didn't retain CST frustration/increased CST frustration",
  "Lack of Focus",
  "Control & Ownership of Call",
  "Increased verification time from 2nd-line team",
];

export const HOLD_REASONS = [
  "Knowledge Gap (Clarify in Comment)",
  "Increased verification time from 2nd-line team",
  "Needed further support",
  "Evading CST complaint/issue",
  "Not taking ownership of case/issue",
  "Lack of Concentration (re-checking CST issue or solution provided)",
];

export const SUB_TYPE_OPTIONS = [
  "Call Opening/Closure",
  "Choice of words/Avoid Slang/Technical Terms/Customer name",
  "Tone of voice",
  "Showing Empathy/handling objection/Interrupting the Customer",
  "Active listening",
  "Hold",
  "Customer Profile/required data",
  "Correct information provided",
  "Missing Information",
  "Ticket Escalation and Status",
  "Ticket description",
  "Transfer Process",
  "Professionalism/Attitude",
  "Ticket creation and categorization for the closed Interactions",
  "Control the call/Comprehension",
  "Ticketing Tree",
];

export const CALL_SUBCATEGORY_OPTIONS = [
  "Account Maintenance & Verification",
  "Billing Inquiry & Invoicing",
  "Dispute & Refund Request",
  "Technical Support / App Troubleshooting",
  "Service Activation & Provisioning",
  "Order Status & Shipping Tracking",
  "Cancellation & Downgrade Request",
  "Complaint / Escalation Handling",
  "General Inquiry & Information Request",
  "Feedback & Suggestions",
];

export const emptyMetadata = () => ({
  // Core Issue RCA (Screenshot 2)
  core_issue_rca_l1: "",
  core_issue_rca_l2: "",
  core_issue_rca_l3: "",

  // DSAT (Screenshot 1)
  dsat: "",
  dsat_reason_l1: "",
  dsat_reason_l2: "",
  dsat_reason_l3: "",
  csat: "",

  // Sub-Type & Call Subcategory (Screenshot 1)
  sub_type: "",
  call_subcategory: "",
  ticket_type: "",

  // Repeated Interaction (last 2 days) (Screenshot 1)
  repeated_interaction: "",
  repeated_interaction_reason_l1: "",
  repeated_interaction_reason_l2: "",
  repeated_interaction_reason_l3: "",

  // Solved Customer Issue (FCR) (Screenshot 1)
  fcr: "",
  fcr_reason_l1: "",
  fcr_reason_l2: "",
  fcr_reason_l3: "",

  // Agent follow the service mapping (Screenshot 1)
  service_mapping: "",
  service_mapping_reason_l1: "",
  service_mapping_reason_l2: "",
  service_mapping_reason_l3: "",

  // Valid Hold (Screenshot 1)
  valid_hold: "",
  hold_reason: "",

  // Valid AHT (Screenshot 1)
  valid_aht: "",
  long_aht_reason: "",

  // Transaction details
  transaction_date: "",
  email_date: "",
  call_duration: "",
  monitoring_type: "",
  link: "",

  // Feedback & Verbatim (Screenshot 3)
  customer_verbatim_voc: "",
  comment: "",
  call_summary: "",
  feedback_to_agent: "",
});
