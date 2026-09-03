import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, logAudit } from "@/lib/qms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Save, BookA, Target, Settings as SettingsIcon } from "lucide-react";
import { resilientAll, usePolledData } from "@/lib/dataLoading";

const DEFAULTS = [
  { key: "evaluation_edit_window_hours", value: "24", category: "Evaluation", description: "Hours after completion an evaluation can be edited (Coach/OTL)" },
  { key: "coaching_sla_hours", value: "24", category: "Coaching", description: "Coaching SLA in hours" },
  { key: "calibration_tolerance", value: "2", category: "Calibration", description: "Max attribute differences for calibrated" },
  { key: "non_critical_error_threshold", value: "4", category: "Evaluation", description: "Non-critical errors to fail an evaluation" },
  { key: "rf_period_months", value: "4", category: "Repeated Failure", description: "RF monitoring period in months" },
  { key: "rf_critical_threshold", value: "2", category: "Repeated Failure", description: "Critical failures to trigger RF" },
  { key: "rf_noncritical_eval_threshold", value: "2", category: "Repeated Failure", description: "Non-critical failing evaluations to trigger RF" },
  { key: "rf_noncritical_error_threshold", value: "4", category: "Repeated Failure", description: "Non-critical errors per evaluation for RF" },
  { key: "rf_assessment_pass_score", value: "90", category: "Repeated Failure", description: "RF assessment passing score %" },
  { key: "exam_default_passing_score", value: "90", category: "Exams", description: "Default exam passing score %" },
];

export default function SystemSettings() {
  const { profile } = useProfile();
  const [tab, setTab] = useState("settings");
  const [settings, setSettings] = useState([]);
  const [draft, setDraft] = useState({});
  const [glossary, setGlossary] = useState([]);
  const [targets, setTargets] = useState([]);

  const load = async () => {
    const [s, g, t] = await resilientAll([
      base44.entities.SystemSetting.list(),
      base44.entities.Glossary.list(),
      base44.entities.KPITarget.filter({ active: true }),
    ]);
    setSettings(s || []);
    setGlossary(g || []);
    setTargets(t || []);
    const d = {};
    (s || []).forEach((x) => (d[x.key] = x.value));
    DEFAULTS.forEach((def) => { if (d[def.key] == null) d[def.key] = def.value; });
    setDraft(d);
  };
  usePolledData(load);

  const saveSettings = async () => {
    await Promise.allSettled(DEFAULTS.map(async (def) => {
      const existing = settings.find((s) => s.key === def.key);
      if (existing) {
        if (existing.value !== draft[def.key]) {
          await base44.entities.SystemSetting.update(existing.id, { key: def.key, value: String(draft[def.key]), category: def.category, description: def.description });
          await logAudit({ action: "System setting modified", module: "Administration", record_id: existing.id, previous_value: existing.value, new_value: draft[def.key] });
        }
      } else {
        await base44.entities.SystemSetting.create({ key: def.key, value: String(draft[def.key]), category: def.category, description: def.description });
        await logAudit({ action: "System setting created", module: "Administration", new_value: { key: def.key, value: draft[def.key] } });
      }
    }));
    load();
    alert("Settings saved.");
  };

  const saveGlossary = async (key, display) => {
    const existing = glossary.find((g) => g.system_key === key);
    if (existing) {
      await base44.entities.Glossary.update(existing.id, { display_name: display });
      await logAudit({ action: "Glossary changed", module: "Administration", record_id: existing.id, previous_value: existing.display_name, new_value: display });
    } else {
      await base44.entities.Glossary.create({ system_key: key, default_name: key.charAt(0) + key.slice(1).toLowerCase(), display_name: display, active: true });
      await logAudit({ action: "Glossary created", module: "Administration", new_value: { key, display } });
    }
    load();
  };

  const saveTarget = async (kpi, target) => {
    const existing = targets.find((t) => t.kpi === kpi && !t.lob_id);
    if (existing) {
      await base44.entities.KPITarget.update(existing.id, { target: Number(target) });
      await logAudit({ action: "KPI target modified", module: "Administration", record_id: existing.id, previous_value: existing.target, new_value: target });
    } else {
      await base44.entities.KPITarget.create({ kpi, target: Number(target), warning_threshold: Number(target) - 3, critical_threshold: Number(target) - 5, active: true, effective_date: new Date().toISOString().slice(0, 10) });
      await logAudit({ action: "KPI target created", module: "Administration", new_value: { kpi, target } });
    }
    load();
  };

  if (!hasPermission(profile, "Manage System Settings")) {
    return <div className="text-center text-slate-400 py-20">You do not have permission to access System Settings.</div>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">System Settings</h1>
        <p className="text-sm text-slate-500">Configure business rules, targets and terminology — no code changes required.</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="settings"><SettingsIcon size={14} className="mr-1" /> Rules</TabsTrigger>
          <TabsTrigger value="targets"><Target size={14} className="mr-1" /> KPI Targets</TabsTrigger>
          <TabsTrigger value="glossary"><BookA size={14} className="mr-1" /> Glossary</TabsTrigger>
        </TabsList>

        <TabsContent value="settings" className="space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            {DEFAULTS.map((def) => (
              <div key={def.key} className="grid grid-cols-1 md:grid-cols-3 gap-2 items-center border-b border-slate-100 pb-3 last:border-0">
                <div>
                  <div className="font-medium text-slate-800 text-sm">{def.description}</div>
                  <div className="text-xs text-slate-400">{def.category} · {def.key}</div>
                </div>
                <Input type="number" value={draft[def.key] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [def.key]: e.target.value }))} />
                <div className="text-xs text-slate-400">Default: {def.value}</div>
              </div>
            ))}
            <Button onClick={saveSettings}><Save size={16} className="mr-1" /> Save Settings</Button>
          </div>
        </TabsContent>

        <TabsContent value="targets" className="space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <TargetTable targets={targets} onSave={saveTarget} />
          </div>
        </TabsContent>

        <TabsContent value="glossary" className="space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <GlossaryEditor glossary={glossary} onSave={saveGlossary} />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function TargetTable({ targets, onSave }) {
  const KPIS = ["Overall Quality", "Customer Critical Accuracy", "Business Critical Accuracy", "Compliance", "Non-Critical Accuracy", "Pass Rate"];
  const [vals, setVals] = useState({});
  useEffect(() => {
    const v = {};
    KPIS.forEach((k) => { const t = targets.find((x) => x.kpi === k && !x.lob_id); v[k] = t?.target ?? 95; });
    setVals(v);
  }, [targets]);
  return (
    <div className="space-y-2">
      {KPIS.map((kpi) => (
        <div key={kpi} className="flex items-center gap-3 border-b border-slate-100 pb-2 last:border-0">
          <div className="flex-1 text-sm font-medium text-slate-700">{kpi}</div>
          <Input type="number" value={vals[kpi] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [kpi]: e.target.value }))} className="w-24" />
          <Button size="sm" onClick={() => onSave(kpi, vals[kpi])}>Set</Button>
        </div>
      ))}
    </div>
  );
}

function GlossaryEditor({ glossary, onSave }) {
  const TERMS = [
    { key: "PROJECT", default: "Project" },
    { key: "EVALUATION", default: "Evaluation" },
    { key: "COACHING", default: "Coaching" },
    { key: "AGENT", default: "Agent" },
    { key: "LOB", default: "LOB" },
    { key: "CALIBRATION", default: "Calibration" },
    { key: "RF", default: "Repeated Failure" },
    { key: "EXAM", default: "Monthly Exam" },
  ];
  const [vals, setVals] = useState({});
  useEffect(() => {
    const v = {};
    TERMS.forEach((t) => { const g = glossary.find((x) => x.system_key === t.key); v[t.key] = g?.display_name || t.default; });
    setVals(v);
  }, [glossary]);
  return (
    <div className="space-y-2">
      {TERMS.map((t) => (
        <div key={t.key} className="flex items-center gap-3 border-b border-slate-100 pb-2 last:border-0">
          <div className="flex-1 text-sm font-medium text-slate-700">{t.default}</div>
          <Input value={vals[t.key] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [t.key]: e.target.value }))} className="w-48" />
          <Button size="sm" onClick={() => onSave(t.key, vals[t.key])}>Apply</Button>
        </div>
      ))}
    </div>
  );
}