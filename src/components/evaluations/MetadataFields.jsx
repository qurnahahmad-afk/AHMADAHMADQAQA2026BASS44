import React from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  RCA_L1, RCA_L2, RCA_L3_BY_L2,
  SERVICE_MAPPING_L1, SERVICE_MAPPING_L2, SERVICE_MAPPING_L3_BY_L2,
  FCR_L1, FCR_L2, FCR_L3_BY_L2,
  CSAT_OPTIONS, DSAT_L1, DSAT_L2, DSAT_L3_BY_L2,
  REPEATED_INTERACTION_L1, REPEATED_INTERACTION_L2, REPEATED_INTERACTION_L3_BY_L2,
  AHT_REASONS, HOLD_REASONS, SUB_TYPE_OPTIONS, CALL_SUBCATEGORY_OPTIONS,
} from "@/lib/scorecardOptions";
import CallDetailsFields from "@/components/evaluations/CallDetailsFields";

function Field({ label, children, full }) {
  return (
    <div className={full ? "sm:col-span-2 md:col-span-3" : ""}>
      <Label className="text-xs text-slate-500 font-medium">{label}</Label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function OptSelect({ value, onChange, options, placeholder }) {
  const opts = options && options.length ? options : [];
  return (
    <Select value={value || ""} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-full bg-white">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {opts.map((o) => (
          <SelectItem key={o} value={o}>{o}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function YesNo({ value, onChange, yesLabel = "Yes", noLabel = "No" }) {
  return (
    <div className="flex gap-1.5">
      {["yes", "no"].map((v) => {
        const isSelected = value === v;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onChange(isSelected ? "" : v)}
            className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors ${
              isSelected
                ? v === "yes"
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                  : "bg-rose-600 text-white border-rose-600 shadow-xs"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {v === "yes" ? yesLabel : noLabel}
          </button>
        );
      })}
    </div>
  );
}

export default function MetadataFields({ metadata, setMetadata, metadataOptions }) {
  const set = (key, value) => setMetadata((m) => ({ ...m, [key]: value }));
  const mo = metadataOptions || {};

  // Use Excel-derived options with fallback to standard defaults
  const opts = (key, fallback) => {
    const v = mo[key];
    return v && v.length ? v : fallback;
  };
  const cascadingOpts = (mapKey, fallbackMap, l2) => {
    const m = mo[mapKey];
    if (m && Object.keys(m).length && l2 && m[l2]) return m[l2];
    if (m && Object.keys(m).length && l2 && !m[l2]) {
      const flat = mo[mapKey.replace("_by_l2", "")];
      if (flat && flat.length) return flat;
    }
    return fallbackMap[l2] || [];
  };

  const rcaL1 = opts("rca_l1", RCA_L1);
  const rcaL2 = opts("rca_l2", RCA_L2);
  const rcaL3 = (l2) => cascadingOpts("rca_l3_by_l2", RCA_L3_BY_L2, l2);

  const smL1 = opts("sm_l1", SERVICE_MAPPING_L1);
  const smL2 = opts("sm_l2", SERVICE_MAPPING_L2);
  const smL3 = (l2) => cascadingOpts("sm_l3_by_l2", SERVICE_MAPPING_L3_BY_L2, l2);

  const fcrL1 = opts("fcr_l1", FCR_L1);
  const fcrL2 = opts("fcr_l2", FCR_L2);
  const fcrL3 = (l2) => cascadingOpts("fcr_l3_by_l2", FCR_L3_BY_L2, l2);

  const dsatL1 = opts("dsat_l1", DSAT_L1);
  const dsatL2 = opts("dsat_l2", DSAT_L2);
  const dsatL3 = (l2) => cascadingOpts("dsat_l3_by_l2", DSAT_L3_BY_L2, l2);

  const repL1 = opts("repeated_interaction_l1", REPEATED_INTERACTION_L1);
  const repL2 = opts("repeated_interaction_l2", REPEATED_INTERACTION_L2);
  const repL3 = (l2) => cascadingOpts("repeated_interaction_l3_by_l2", REPEATED_INTERACTION_L3_BY_L2, l2);

  const csatOpts = opts("csat", CSAT_OPTIONS);
  const ahtReasons = opts("aht", AHT_REASONS);
  const holdReasons = opts("hold", HOLD_REASONS);
  const subTypeOpts = opts("sub_type", SUB_TYPE_OPTIONS);
  const callSubCatOpts = opts("call_subcategory", CALL_SUBCATEGORY_OPTIONS);

  // Cascading resets
  const setRcaL2 = (v) => setMetadata((m) => ({ ...m, core_issue_rca_l2: v, core_issue_rca_l3: "" }));
  const setSmL2 = (v) => setMetadata((m) => ({ ...m, service_mapping_reason_l2: v, service_mapping_reason_l3: "" }));
  const setFcrL2 = (v) => setMetadata((m) => ({ ...m, fcr_reason_l2: v, fcr_reason_l3: "" }));
  const setDsatL2 = (v) => setMetadata((m) => ({ ...m, dsat_reason_l2: v, dsat_reason_l3: "" }));
  const setRepL2 = (v) => setMetadata((m) => ({ ...m, repeated_interaction_reason_l2: v, repeated_interaction_reason_l3: "" }));

  const setServiceMapping = (v) => setMetadata((m) => ({
    ...m,
    service_mapping: v,
    service_mapping_reason_l1: "",
    service_mapping_reason_l2: "",
    service_mapping_reason_l3: "",
  }));
  const setFcr = (v) => setMetadata((m) => ({
    ...m,
    fcr: v,
    fcr_reason_l1: "",
    fcr_reason_l2: "",
    fcr_reason_l3: "",
  }));
  const setDsat = (v) => setMetadata((m) => ({
    ...m,
    dsat: v,
    dsat_reason_l1: "",
    dsat_reason_l2: "",
    dsat_reason_l3: "",
  }));
  const setRepeatedInteraction = (v) => setMetadata((m) => ({
    ...m,
    repeated_interaction: v,
    repeated_interaction_reason_l1: "",
    repeated_interaction_reason_l2: "",
    repeated_interaction_reason_l3: "",
  }));
  const setAht = (v) => setMetadata((m) => ({
    ...m,
    valid_aht: v,
    aht: v,
    long_aht_reason: "",
    aht_reason: "",
  }));
  const setHold = (v) => setMetadata((m) => ({
    ...m,
    valid_hold: v,
    hold: v,
    hold_reason: "",
  }));

  return (
    <div className="space-y-4">
      <CallDetailsFields metadata={metadata} setMetadata={setMetadata} />

      {/* 1. DSAT & CSAT (Screenshot 1) */}
      <div className="border border-slate-200 bg-white rounded-lg p-3.5 shadow-xs">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h4 className="font-semibold text-slate-800 text-sm">DSAT</h4>
            <span className="text-xs text-slate-400">Customer dissatisfaction indicator & reasons</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-500">DSAT?</span>
            <YesNo value={metadata.dsat} onChange={setDsat} />
          </div>
        </div>
        {metadata.dsat === "yes" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <Field label="DSAT reason L1">
              <OptSelect value={metadata.dsat_reason_l1} onChange={(v) => set("dsat_reason_l1", v)} options={dsatL1} placeholder="Select L1" />
            </Field>
            <Field label="DSAT reason L2">
              <OptSelect value={metadata.dsat_reason_l2} onChange={setDsatL2} options={dsatL2} placeholder="Select L2" />
            </Field>
            <Field label="DSAT reason L3">
              <OptSelect value={metadata.dsat_reason_l3} onChange={(v) => set("dsat_reason_l3", v)} options={dsatL3(metadata.dsat_reason_l2)} placeholder="Select L3" />
            </Field>
          </div>
        )}
        <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="CSAT Score">
            <OptSelect value={metadata.csat} onChange={(v) => set("csat", v)} options={csatOpts} placeholder="Select CSAT" />
          </Field>
        </div>
      </div>

      {/* 2. Sub-Type & Call Subcategory (Screenshot 1) */}
      <div className="border border-slate-200 bg-white rounded-lg p-3.5 shadow-xs">
        <h4 className="font-semibold text-slate-800 text-sm mb-2.5">Sub-Type & Categorization</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Sub-Type">
            <OptSelect value={metadata.sub_type} onChange={(v) => set("sub_type", v)} options={subTypeOpts} placeholder="Select sub-type" />
          </Field>
          <Field label="call subcategory logs/tickets">
            <OptSelect value={metadata.call_subcategory} onChange={(v) => set("call_subcategory", v)} options={callSubCatOpts} placeholder="Select subcategory logs" />
          </Field>
        </div>
      </div>

      {/* 3. Repeated Interaction (last 2 days) (Screenshot 1) */}
      <div className="border border-slate-200 bg-white rounded-lg p-3.5 shadow-xs">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h4 className="font-semibold text-slate-800 text-sm">Repeated Interaction (last 2 days)</h4>
            <span className="text-xs text-slate-400">Did customer contact within the last 48 hours?</span>
          </div>
          <YesNo value={metadata.repeated_interaction} onChange={setRepeatedInteraction} />
        </div>
        {metadata.repeated_interaction === "yes" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <Field label="Repeated Interaction Reason L1">
              <OptSelect value={metadata.repeated_interaction_reason_l1} onChange={(v) => set("repeated_interaction_reason_l1", v)} options={repL1} placeholder="Select L1" />
            </Field>
            <Field label="Repeated Interaction Reason L2">
              <OptSelect value={metadata.repeated_interaction_reason_l2} onChange={setRepL2} options={repL2} placeholder="Select L2" />
            </Field>
            <Field label="Repeated Interaction Reason L3">
              <OptSelect value={metadata.repeated_interaction_reason_l3} onChange={(v) => set("repeated_interaction_reason_l3", v)} options={repL3(metadata.repeated_interaction_reason_l2)} placeholder="Select L3" />
            </Field>
          </div>
        )}
      </div>

      {/* 4. Solved Customer Issue (FCR) (Screenshot 1) */}
      <div className="border border-slate-200 bg-white rounded-lg p-3.5 shadow-xs">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h4 className="font-semibold text-slate-800 text-sm">Solved Customer Issue (FCR)</h4>
            <span className="text-xs text-slate-400">First contact resolution achieved</span>
          </div>
          <YesNo value={metadata.fcr} onChange={setFcr} />
        </div>
        {metadata.fcr === "no" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <Field label="FCR Not Achieved Reason L1">
              <OptSelect value={metadata.fcr_reason_l1 || metadata.fcr_l1} onChange={(v) => { set("fcr_reason_l1", v); set("fcr_l1", v); }} options={fcrL1} placeholder="Select L1" />
            </Field>
            <Field label="FCR Not Achieved Reason L2">
              <OptSelect value={metadata.fcr_reason_l2 || metadata.fcr_l2} onChange={(v) => { setFcrL2(v); set("fcr_l2", v); }} options={fcrL2} placeholder="Select L2" />
            </Field>
            <Field label="FCR Not Achieved Reason L3">
              <OptSelect value={metadata.fcr_reason_l3 || metadata.fcr_l3} onChange={(v) => { set("fcr_reason_l3", v); set("fcr_l3", v); }} options={fcrL3(metadata.fcr_reason_l2 || metadata.fcr_l2)} placeholder="Select L3" />
            </Field>
          </div>
        )}
      </div>

      {/* 5. Agent follow the service mapping (Screenshot 1) */}
      <div className="border border-slate-200 bg-white rounded-lg p-3.5 shadow-xs">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h4 className="font-semibold text-slate-800 text-sm">Agent follow the service mapping</h4>
            <span className="text-xs text-slate-400">Did agent follow standard service mapping workflows?</span>
          </div>
          <YesNo value={metadata.service_mapping} onChange={setServiceMapping} />
        </div>
        {metadata.service_mapping === "no" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <Field label="Not Follow service mapping Reason L1">
              <OptSelect value={metadata.service_mapping_reason_l1 || metadata.service_mapping_l1} onChange={(v) => { set("service_mapping_reason_l1", v); set("service_mapping_l1", v); }} options={smL1} placeholder="Select L1" />
            </Field>
            <Field label="Not Follow service mapping Reason L2">
              <OptSelect value={metadata.service_mapping_reason_l2 || metadata.service_mapping_l2} onChange={(v) => { setSmL2(v); set("service_mapping_l2", v); }} options={smL2} placeholder="Select L2" />
            </Field>
          </div>
        )}
      </div>

      {/* 6. Valid Hold & Valid AHT (Screenshot 1) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="border border-slate-200 bg-white rounded-lg p-3.5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h4 className="font-semibold text-slate-800 text-sm">Valid Hold</h4>
              <span className="text-xs text-slate-400">Hold time protocol</span>
            </div>
            <YesNo value={metadata.valid_hold || metadata.hold} onChange={setHold} />
          </div>
          {(metadata.valid_hold === "no" || metadata.hold === "no") && (
            <div className="mt-2.5 pt-2 border-t border-slate-100">
              <Field label="Hold Reason">
                <OptSelect value={metadata.hold_reason} onChange={(v) => set("hold_reason", v)} options={holdReasons} placeholder="Select hold reason" />
              </Field>
            </div>
          )}
        </div>

        <div className="border border-slate-200 bg-white rounded-lg p-3.5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h4 className="font-semibold text-slate-800 text-sm">Valid AHT</h4>
              <span className="text-xs text-slate-400">Average handling time</span>
            </div>
            <YesNo value={metadata.valid_aht || metadata.aht} onChange={setAht} />
          </div>
          {(metadata.valid_aht === "no" || metadata.aht === "no") && (
            <div className="mt-2.5 pt-2 border-t border-slate-100">
              <Field label="Long AHT Reason">
                <OptSelect value={metadata.long_aht_reason || metadata.aht_reason} onChange={(v) => { set("long_aht_reason", v); set("aht_reason", v); }} options={ahtReasons} placeholder="Select AHT reason" />
              </Field>
            </div>
          )}
        </div>
      </div>

      {/* 7. Core Issue (RCA) L1, L2, L3 (Screenshot 2) */}
      <div className="border border-slate-200 bg-white rounded-lg p-3.5 shadow-xs">
        <h4 className="font-semibold text-slate-800 text-sm mb-2.5">Core Issue (RCA)</h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Core Issue (RCA) L1">
            <OptSelect value={metadata.core_issue_rca_l1} onChange={(v) => set("core_issue_rca_l1", v)} options={rcaL1} placeholder="Select RCA L1" />
          </Field>
          <Field label="Core Issue (RCA) L2">
            <OptSelect value={metadata.core_issue_rca_l2} onChange={setRcaL2} options={rcaL2} placeholder="Select RCA L2" />
          </Field>
          <Field label="Core Issue (RCA) L3">
            <OptSelect value={metadata.core_issue_rca_l3} onChange={(v) => set("core_issue_rca_l3", v)} options={rcaL3(metadata.core_issue_rca_l2)} placeholder="Select RCA L3" />
          </Field>
        </div>
      </div>

      {/* 8. Feedback, Customer Verbatim (VOC), Comments, Call Summary (Screenshot 3) */}
      <div className="border border-slate-200 bg-white rounded-lg p-3.5 space-y-3.5 shadow-xs">
        <h4 className="font-semibold text-slate-800 text-sm">Customer Feedback & Evaluation Summary</h4>
        <Field label="Customer Verbatim (VOC)" full>
          <Textarea
            value={metadata.customer_verbatim || metadata.customer_verbatim_voc || ""}
            onChange={(e) => { set("customer_verbatim", e.target.value); set("customer_verbatim_voc", e.target.value); }}
            placeholder="Direct voice of customer verbatim or transcript quotes..."
            rows={2}
          />
        </Field>
        <Field label="Comment" full>
          <Textarea
            value={metadata.comment || ""}
            onChange={(e) => set("comment", e.target.value)}
            placeholder="Evaluator audit notes and observations..."
            rows={2}
          />
        </Field>
        <Field label="Call Summary" full>
          <Textarea
            value={metadata.call_summary || ""}
            onChange={(e) => set("call_summary", e.target.value)}
            placeholder="Brief summary of the call and customer inquiry..."
            rows={2}
          />
        </Field>
        <Field label="Feedback to Agent (Based on Core Issue)" full>
          <Textarea
            value={metadata.feedback_to_agent || ""}
            onChange={(e) => set("feedback_to_agent", e.target.value)}
            placeholder="Actionable coaching feedback delivered to the agent..."
            rows={2}
          />
        </Field>
      </div>
    </div>
  );
}
