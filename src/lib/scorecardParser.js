import * as XLSX from "xlsx";
import {
  RCA_L1, RCA_L2, RCA_L3_BY_L2,
  SERVICE_MAPPING_L1, SERVICE_MAPPING_L2, SERVICE_MAPPING_L3_BY_L2,
  FCR_L1, FCR_L2, FCR_L3_BY_L2,
  CSAT_OPTIONS, DSAT_L1, DSAT_L2, DSAT_L3_BY_L2,
  AHT_REASONS, HOLD_REASONS, SUB_TYPE_OPTIONS,
  REPEATED_INTERACTION_L1, REPEATED_INTERACTION_L2, REPEATED_INTERACTION_L3_BY_L2,
  CALL_SUBCATEGORY_OPTIONS,
} from "./scorecardOptions";

const slug = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

// Helper to clean string cell values
const cleanStr = (v) => {
  if (v == null) return "";
  const s = String(v).trim();
  return s === "undefined" || s === "null" ? "" : s;
};

// Check if a row or string matches metadata/tracking fields
export const isMetadataAttribute = (str) => {
  const s = cleanStr(str).toLowerCase();
  return (
    s.includes("dsat") ||
    s.includes("repeated interaction") ||
    s.includes("fcr") ||
    s.includes("first call resolution") ||
    s.includes("solved customer issue") ||
    s.includes("service mapping") ||
    s.includes("valid hold") ||
    s.includes("hold reason") ||
    s.includes("valid aht") ||
    s.includes("long aht") ||
    s.includes("aht reason") ||
    s.includes("core issue") ||
    s.includes("rca") ||
    s.includes("customer verbatim") ||
    s.includes("voc") ||
    s.includes("call summary") ||
    s.includes("call subcategory") ||
    s.includes("sub-type") ||
    s.includes("sub type") ||
    s.includes("feedback to agent") ||
    s.includes("comment")
  );
};

// Classify attribute critical type
export const classifyCriticalType = (sectionName, attrName, explicitType) => {
  const combined = `${sectionName || ""} ${attrName || ""} ${explicitType || ""}`.toLowerCase();
  if (combined.includes("compliance") || combined.includes("verification") || combined.includes("policy") || combined.includes("security") || combined.includes("pci")) {
    return "compliance";
  }
  if (combined.includes("customer critical") || combined.includes("cust critical") || combined.includes("knowledge") || combined.includes("troubleshooting") || combined.includes("escalation") || combined.includes("attitude") || combined.includes("professionalism")) {
    return "customer_critical";
  }
  if (combined.includes("business critical") || combined.includes("biz critical") || combined.includes("categorization") || combined.includes("tree") || combined.includes("control the call")) {
    return "business_critical";
  }
  if (combined.includes("softskill") || combined.includes("soft skill") || combined.includes("communication") || combined.includes("opening") || combined.includes("closure") || combined.includes("empathy") || combined.includes("listening") || combined.includes("tone")) {
    return "non_critical";
  }
  if (explicitType) {
    const exp = explicitType.toLowerCase();
    if (exp.includes("fatal") || exp.includes("critical")) return "customer_critical";
    if (exp.includes("non")) return "non_critical";
  }
  return "non_critical";
};

/**
 * Parse an Excel scorecard file (.xlsx, .xls, .csv) into a structured Scorecard Form Version object.
 * Supports:
 * - Tabular Multi-Column Sheets (Section, Attribute, Weight, Criticality, Definition)
 * - Row-grouped Hierarchical Sheets
 * - List of Attributes Sheets (like user provided screenshots)
 * - Multi-sheet Lookups / Dropdowns / Cascading Lists (RCA, DSAT, FCR, Repeated Interaction, Service Mapping)
 * - Custom formulas and scoring parameters
 */
export async function parseScorecardExcel(fileOrBuffer, fileName = "Scorecard") {
  let workbook;
  if (fileOrBuffer instanceof ArrayBuffer || fileOrBuffer instanceof Uint8Array) {
    workbook = XLSX.read(fileOrBuffer, { type: "array" });
  } else if (typeof fileOrBuffer === "string") {
    workbook = XLSX.read(fileOrBuffer, { type: "binary" });
  } else if (fileOrBuffer && typeof fileOrBuffer.arrayBuffer === "function") {
    const ab = await fileOrBuffer.arrayBuffer();
    workbook = XLSX.read(ab, { type: "array" });
    if (fileOrBuffer.name) fileName = fileOrBuffer.name;
  } else {
    throw new Error("Invalid file provided for scorecard extraction.");
  }

  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    throw new Error("Uploaded workbook contains no sheets.");
  }

  const warnings = [];
  const formName = fileName.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ").trim() || "QA Scorecard";

  // Identify primary evaluation sheet and lookup sheets
  let evalSheetName = sheetNames[0];
  let lookupSheetNames = [];

  for (const name of sheetNames) {
    const l = name.toLowerCase();
    if (l.includes("scorecard") || l.includes("eval") || l.includes("form") || l.includes("audit") || l.includes("sheet1") || l.includes("main")) {
      evalSheetName = name;
      break;
    }
  }

  lookupSheetNames = sheetNames.filter((n) => n !== evalSheetName);

  // Parse lookup/dropdown sheet if exists
  const extractedOptions = {
    rca_l1: [...RCA_L1],
    rca_l2: [...RCA_L2],
    rca_l3_by_l2: JSON.parse(JSON.stringify(RCA_L3_BY_L2)),
    sm_l1: [...SERVICE_MAPPING_L1],
    sm_l2: [...SERVICE_MAPPING_L2],
    sm_l3_by_l2: JSON.parse(JSON.stringify(SERVICE_MAPPING_L3_BY_L2)),
    fcr_l1: [...FCR_L1],
    fcr_l2: [...FCR_L2],
    fcr_l3_by_l2: JSON.parse(JSON.stringify(FCR_L3_BY_L2)),
    csat: [...CSAT_OPTIONS],
    dsat_l1: [...DSAT_L1],
    dsat_l2: [...DSAT_L2],
    dsat_l3_by_l2: JSON.parse(JSON.stringify(DSAT_L3_BY_L2)),
    repeated_interaction_l1: [...REPEATED_INTERACTION_L1],
    repeated_interaction_l2: [...REPEATED_INTERACTION_L2],
    repeated_interaction_l3_by_l2: JSON.parse(JSON.stringify(REPEATED_INTERACTION_L3_BY_L2)),
    aht: [...AHT_REASONS],
    hold: [...HOLD_REASONS],
    sub_type: [...SUB_TYPE_OPTIONS],
    call_subcategory: [...CALL_SUBCATEGORY_OPTIONS],
  };

  // Inspect lookup sheets for custom option lists
  lookupSheetNames.forEach((sName) => {
    const sheet = workbook.Sheets[sName];
    if (!sheet) return;
    const json = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
    if (!json || json.length === 0) return;

    // Scan column headers in lookup sheet
    const headerRow = json[0] || [];
    headerRow.forEach((colHeader, cIdx) => {
      const h = cleanStr(colHeader).toLowerCase();
      const colValues = json.slice(1).map((row) => cleanStr(row[cIdx])).filter(Boolean);
      if (colValues.length === 0) return;

      if (h.includes("rca") && h.includes("l1")) extractedOptions.rca_l1 = Array.from(new Set([...extractedOptions.rca_l1, ...colValues]));
      else if (h.includes("rca") && h.includes("l2")) extractedOptions.rca_l2 = Array.from(new Set([...extractedOptions.rca_l2, ...colValues]));
      else if (h.includes("dsat") && h.includes("l1")) extractedOptions.dsat_l1 = Array.from(new Set([...extractedOptions.dsat_l1, ...colValues]));
      else if (h.includes("dsat") && h.includes("l2")) extractedOptions.dsat_l2 = Array.from(new Set([...extractedOptions.dsat_l2, ...colValues]));
      else if (h.includes("fcr") && h.includes("l1")) extractedOptions.fcr_l1 = Array.from(new Set([...extractedOptions.fcr_l1, ...colValues]));
      else if (h.includes("fcr") && h.includes("l2")) extractedOptions.fcr_l2 = Array.from(new Set([...extractedOptions.fcr_l2, ...colValues]));
      else if (h.includes("repeated") && h.includes("l1")) extractedOptions.repeated_interaction_l1 = Array.from(new Set([...extractedOptions.repeated_interaction_l1, ...colValues]));
      else if (h.includes("repeated") && h.includes("l2")) extractedOptions.repeated_interaction_l2 = Array.from(new Set([...extractedOptions.repeated_interaction_l2, ...colValues]));
      else if (h.includes("hold")) extractedOptions.hold = Array.from(new Set([...extractedOptions.hold, ...colValues]));
      else if (h.includes("aht")) extractedOptions.aht = Array.from(new Set([...extractedOptions.aht, ...colValues]));
      else if (h.includes("sub") && (h.includes("type") || h.includes("category"))) extractedOptions.sub_type = Array.from(new Set([...extractedOptions.sub_type, ...colValues]));
      else if (h.includes("subcategory") || h.includes("ticket")) extractedOptions.call_subcategory = Array.from(new Set([...extractedOptions.call_subcategory, ...colValues]));
    });
  });

  // Parse Main Scorecard Sheet
  const mainSheet = workbook.Sheets[evalSheetName];
  const rows = XLSX.utils.sheet_to_json(mainSheet, { header: 1, defval: "" });

  if (!rows || rows.length === 0) {
    throw new Error(`Sheet "${evalSheetName}" is empty.`);
  }

  // Detect Column Header Positions (if tabular)
  let headerRowIndex = -1;
  let colIdx = {
    category: -1,
    attribute: -1,
    weight: -1,
    critical: -1,
    definition: -1,
    type: -1,
  };

  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const row = rows[r] || [];
    let matchCount = 0;
    const testCols = { category: -1, attribute: -1, weight: -1, critical: -1, definition: -1, type: -1 };

    row.forEach((cell, i) => {
      const txt = cleanStr(cell).toLowerCase();
      if (!txt) return;
      if (txt.includes("category") || txt.includes("section") || txt.includes("dimension") || txt.includes("domain") || txt.includes("module")) {
        testCols.category = i;
        matchCount++;
      } else if (txt.includes("attribute") || txt.includes("parameter") || txt.includes("question") || txt.includes("criteria") || txt.includes("kpi") || txt.includes("item") || txt.includes("checkpoint")) {
        testCols.attribute = i;
        matchCount++;
      } else if (txt.includes("weight") || txt.includes("points") || txt.includes("score") || txt.includes("max score") || txt.includes("wt")) {
        testCols.weight = i;
        matchCount++;
      } else if (txt.includes("critical") || txt.includes("fatal") || txt.includes("classification") || txt.includes("type")) {
        testCols.critical = i;
        matchCount++;
      } else if (txt.includes("definition") || txt.includes("description") || txt.includes("guidance") || txt.includes("criteria") || txt.includes("scoring guide") || txt.includes("explanation")) {
        testCols.definition = i;
        matchCount++;
      }
    });

    if (matchCount >= 2 || (testCols.attribute !== -1 && (testCols.category !== -1 || testCols.weight !== -1))) {
      headerRowIndex = r;
      colIdx = testCols;
      break;
    }
  }

  const sectionsMap = new Map(); // sectionName -> { name, weight, critical, attributes: [] }
  const metadataAttributesFound = [];

  // Helper to add attribute to section
  const addAttrToSection = (secName, attrObj) => {
    const sName = secName.trim() || "General Quality";
    if (!sectionsMap.has(sName)) {
      const isCritical = sName.toLowerCase().includes("critical") || sName.toLowerCase().includes("fatal") || sName.toLowerCase().includes("compliance");
      sectionsMap.set(sName, {
        name: sName,
        weight: 0,
        critical: isCritical,
        attributes: [],
      });
    }
    const sec = sectionsMap.get(sName);
    // Ensure attribute id is unique
    let aid = attrObj.id || slug(attrObj.name);
    if (!aid) aid = `attr_${sec.attributes.length + 1}`;
    let uniqueId = aid;
    let counter = 1;
    while (sec.attributes.some((a) => a.id === uniqueId)) {
      uniqueId = `${aid}_${counter++}`;
    }
    sec.attributes.push({ ...attrObj, id: uniqueId });
  };

  if (headerRowIndex !== -1 && colIdx.attribute !== -1) {
    // TABULAR PARSING
    let currentCategory = "General Quality";
    for (let r = headerRowIndex + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const attrRaw = cleanStr(row[colIdx.attribute]);
      const catRaw = colIdx.category !== -1 ? cleanStr(row[colIdx.category]) : "";
      const weightRaw = colIdx.weight !== -1 ? row[colIdx.weight] : 0;
      const critRaw = colIdx.critical !== -1 ? cleanStr(row[colIdx.critical]) : "";
      const defRaw = colIdx.definition !== -1 ? cleanStr(row[colIdx.definition]) : "";

      if (catRaw) currentCategory = catRaw;
      if (!attrRaw) continue;

      if (isMetadataAttribute(attrRaw)) {
        metadataAttributesFound.push(attrRaw);
        continue;
      }

      const weightNum = Number(weightRaw) || 0;
      const criticalType = classifyCriticalType(currentCategory, attrRaw, critRaw);

      addAttrToSection(currentCategory, {
        name: attrRaw,
        weight: weightNum,
        critical: criticalType,
        type: "yes_no",
        definition: defRaw,
      });
    }
  } else {
    // HIERARCHICAL OR LIST-BASED PARSING (handles single-column/grouped attributes like in user screenshots)
    let currentCategory = "Quality & Process Attributes";

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      // Grab the primary text cell from the row (first non-empty cell)
      let primaryText = "";
      let secondaryText = "";
      let numericVal = 0;

      for (let c = 0; c < row.length; c++) {
        const val = row[c];
        const s = cleanStr(val);
        if (!primaryText && s) {
          primaryText = s;
        } else if (!secondaryText && s) {
          secondaryText = s;
        }
        if (typeof val === "number" && !numericVal) {
          numericVal = val;
        }
      }

      if (!primaryText) continue;

      const pLower = primaryText.toLowerCase();

      // Check if this row is a Category Header
      const isKnownCategory =
        pLower === "softskills" ||
        pLower === "soft skills" ||
        pLower === "customer critical" ||
        pLower === "business critical" ||
        pLower === "compliance" ||
        pLower === "compliance critical" ||
        pLower === "process adherence" ||
        pLower === "product knowledge" ||
        pLower === "general quality" ||
        pLower.startsWith("category:") ||
        pLower.startsWith("section:");

      if (isKnownCategory) {
        currentCategory = primaryText.replace(/^(category|section):\s*/i, "").trim();
        continue;
      }

      // Check if it's a Metadata Field (like DSAT, RCA, FCR, Repeated Interaction, Hold, AHT, VOC, Comment, Call Summary)
      if (isMetadataAttribute(primaryText)) {
        metadataAttributesFound.push(primaryText);
        // Also capture any adjacent options in next cells
        const optionsInRow = row.slice(1).map(cleanStr).filter(Boolean);
        if (optionsInRow.length > 0) {
          if (pLower.includes("sub-type") || pLower.includes("sub type")) {
            extractedOptions.sub_type = Array.from(new Set([...extractedOptions.sub_type, ...optionsInRow]));
          } else if (pLower.includes("call subcategory")) {
            extractedOptions.call_subcategory = Array.from(new Set([...extractedOptions.call_subcategory, ...optionsInRow]));
          } else if (pLower.includes("hold reason")) {
            extractedOptions.hold = Array.from(new Set([...extractedOptions.hold, ...optionsInRow]));
          } else if (pLower.includes("aht reason") || pLower.includes("long aht")) {
            extractedOptions.aht = Array.from(new Set([...extractedOptions.aht, ...optionsInRow]));
          }
        }
        continue;
      }

      // It is a Scorable Evaluation Attribute!
      const criticalType = classifyCriticalType(currentCategory, primaryText, secondaryText);

      addAttrToSection(currentCategory, {
        name: primaryText,
        weight: numericVal || 0,
        critical: criticalType,
        type: "yes_no",
        definition: secondaryText && secondaryText !== primaryText ? secondaryText : "",
      });
    }
  }

  // If no scorable sections were detected (or all were metadata fields), build default robust QA sections so evaluation works perfectly
  if (sectionsMap.size === 0) {
    warnings.push("No explicit evaluation question sections found in spreadsheet. Applied standard Quality Assurance criteria sections.");
    addAttrToSection("Softskills", { name: "Call Opening / Closure", weight: 0, critical: "non_critical", type: "yes_no", definition: "Greeting and closing protocol" });
    addAttrToSection("Softskills", { name: "Choice of words / Avoid Slang / Technical Terms / Customer name", weight: 0, critical: "non_critical", type: "yes_no", definition: "Appropriate language and terminology" });
    addAttrToSection("Softskills", { name: "Tone of voice", weight: 0, critical: "non_critical", type: "yes_no", definition: "Professional, warm, helpful tone" });
    addAttrToSection("Softskills", { name: "Showing Empathy / Handling objection / Interrupting the Customer", weight: 0, critical: "non_critical", type: "yes_no", definition: "Active empathy and respectful conversation flow" });
    addAttrToSection("Softskills", { name: "Active listening / Interrupting", weight: 0, critical: "non_critical", type: "yes_no", definition: "Listening attentively without unwarranted interruptions" });
    addAttrToSection("Softskills", { name: "Hold", weight: 0, critical: "non_critical", type: "yes_no", definition: "Proper hold procedure, permission, and refresh" });

    addAttrToSection("Customer Critical", { name: "Ticket Escalation and Status", weight: 0, critical: "customer_critical", type: "yes_no", definition: "Accurate escalation and SLA adherence" });
    addAttrToSection("Customer Critical", { name: "Customer Profile / required data", weight: 0, critical: "customer_critical", type: "yes_no", definition: "Profile verification and data accuracy" });
    addAttrToSection("Customer Critical", { name: "Transfer Process", weight: 0, critical: "customer_critical", type: "yes_no", definition: "Warm transfer protocol followed accurately" });
    addAttrToSection("Customer Critical", { name: "Correct info / knowledge provided", weight: 0, critical: "customer_critical", type: "yes_no", definition: "Providing valid and updated knowledge resolution" });
    addAttrToSection("Customer Critical", { name: "Missing Information (Knowledge)", weight: 0, critical: "customer_critical", type: "yes_no", definition: "No essential troubleshooting steps skipped" });
    addAttrToSection("Customer Critical", { name: "Ticket description", weight: 0, critical: "customer_critical", type: "yes_no", definition: "Comprehensive ticket documentation" });
    addAttrToSection("Customer Critical", { name: "Professionalism / Attitude", weight: 0, critical: "customer_critical", type: "yes_no", definition: "Maintaining professional composure" });

    addAttrToSection("Business Critical", { name: "Ticket Type and Categorization", weight: 0, critical: "business_critical", type: "yes_no", definition: "Selecting accurate case categories and reason codes" });
    addAttrToSection("Business Critical", { name: "Control the call / Comprehension", weight: 0, critical: "business_critical", type: "yes_no", definition: "Steering the interaction effectively" });
    addAttrToSection("Business Critical", { name: "Ticketing tree", weight: 0, critical: "business_critical", type: "yes_no", definition: "Following standard ticketing taxonomy" });

    addAttrToSection("Compliance Critical", { name: "Compliance (Verification, Policy)", weight: 0, critical: "compliance", type: "yes_no", definition: "Security verification, privacy, policy guidelines" });
  }

  const sections = Array.from(sectionsMap.values());

  // Calculate total attribute weights if applicable
  sections.forEach((sec) => {
    sec.weight = (sec.attributes || []).reduce((sum, a) => sum + (Number(a.weight) || 0), 0);
  });

  const scoringConfig = {
    basePass: 100,
    baseFail: 30,
    softskillPenalty: 5,
    softskillFailThreshold: 4,
  };

  const formulas = [
    { name: "baseScore", label: "Base Score", expression: "IF(criticalFailures = 0, 100, 30)" },
    { name: "callScore", label: "Overall Call Score", expression: "MAX(0, baseScore - softskillPenalty * softskillErrors)" },
    { name: "passFail", label: "Result (Pass/Fail)", expression: "IF(criticalFailures >= 1, Failed, IF(softskillErrors >= softskillFailThreshold, Failed, Pass))" },
  ];

  // Full metadata tracking attributes (reflecting user's 3 screenshots)
  const metadata_fields = [
    { id: "dsat", name: "DSAT", type: "yes_no", scorable: false },
    { id: "dsat_reason_l1", name: "DSAT reason L1", type: "select", scorable: false },
    { id: "dsat_reason_l2", name: "DSAT reason L2", type: "select", scorable: false },
    { id: "dsat_reason_l3", name: "DSAT reason L3", type: "select", scorable: false },
    { id: "sub_type", name: "Sub-Type", type: "select", scorable: false },
    { id: "call_subcategory", name: "call subcategory logs/tickets", type: "select", scorable: false },
    { id: "repeated_interaction", name: "Repeated Interaction (last 2 days)", type: "yes_no", scorable: false },
    { id: "repeated_interaction_reason_l1", name: "Repeated Interaction Reason L1", type: "select", scorable: false },
    { id: "repeated_interaction_reason_l2", name: "Repeated Interaction Reason L2", type: "select", scorable: false },
    { id: "repeated_interaction_reason_l3", name: "Repeated Interaction Reason L3", type: "select", scorable: false },
    { id: "fcr", name: "Solved Customer Issue (FCR)", type: "yes_no", scorable: false },
    { id: "fcr_reason_l1", name: "FCR Not Achived Reason L1", type: "select", scorable: false },
    { id: "fcr_reason_l2", name: "FCR Not Achived Reason L2", type: "select", scorable: false },
    { id: "fcr_reason_l3", name: "FCR Not Achived Reason L3", type: "select", scorable: false },
    { id: "service_mapping", name: "Agent follow the service mapping", type: "yes_no", scorable: false },
    { id: "service_mapping_reason_l1", name: "Not Follow service mapping Reason L1", type: "select", scorable: false },
    { id: "service_mapping_reason_l2", name: "Not Follow service mapping Reason L2", type: "select", scorable: false },
    { id: "valid_hold", name: "Valid Hold", type: "yes_no", scorable: false },
    { id: "hold_reason", name: "Hold Reason", type: "select", scorable: false },
    { id: "valid_aht", name: "Valid AHT", type: "yes_no", scorable: false },
    { id: "long_aht_reason", name: "Long AHT Reason", type: "select", scorable: false },
    { id: "core_issue_rca_l1", name: "Core Issue (RCA) L1", type: "select", scorable: false },
    { id: "core_issue_rca_l2", name: "Core Issue (RCA) L2", type: "select", scorable: false },
    { id: "core_issue_rca_l3", name: "Core Issue (RCA) L3", type: "select", scorable: false },
    { id: "customer_verbatim_voc", name: "Customer Verbatum (VOC)", type: "text", scorable: false },
    { id: "comment", name: "Comment", type: "text", scorable: false },
    { id: "call_summary", name: "Call Summary", type: "text", scorable: false },
    { id: "feedback_to_agent", name: "Feedback to Agent (Based on Core Issue)", type: "text", scorable: false },
  ];

  return {
    form_name: formName,
    sections,
    scoring: scoringConfig,
    formulas,
    metadata_fields,
    metadata_options: extractedOptions,
    glossary: {},
    warnings,
  };
}
