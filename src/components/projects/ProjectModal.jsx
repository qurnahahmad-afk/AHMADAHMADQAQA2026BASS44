import React, { useState, useRef, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { logAudit } from "@/lib/qms";
import { parseScorecardExcel } from "@/lib/scorecardParser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Layers, Tag, Upload, Plus, X, FileSpreadsheet } from "lucide-react";

const LOB_PRESETS = ["Inbound Calls", "Outbound Calls", "Email", "Chat", "Back Office"];
const TT_PRESETS = ["Calls", "Emails", "Tickets", "Validations", "Chat", "Follow Up"];

const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export default function ProjectModal({ project, forms, onClose, onSaved }) {
  const isEdit = !!project.id;
  const [name, setName] = useState(project.name || "");
  const [description, setDescription] = useState(project.description || "");
  const [active, setActive] = useState(project.status !== "inactive" && project.status !== "archived");
  const [lobs, setLobs] = useState([]);
  const [lobInput, setLobInput] = useState("");
  const [tts, setTts] = useState([]);
  const [ttInput, setTtInput] = useState("");
  const [existingLobNames, setExistingLobNames] = useState([]);
  const [scoring, setScoring] = useState(
    project.scoring_config || { base_pass: 100, base_fail: 30, softskill_penalty: 5, softskill_fail_threshold: 4 }
  );
  const existingForm = forms.find((f) => f.id === project.evaluation_form_id);
  const defaultForm = existingForm || forms.find((f) => f.id === "form_1") || forms[0];
  const [formId, setFormId] = useState(project.evaluation_form_id || defaultForm?.id || "form_1");
  const [formName, setFormName] = useState(existingForm?.name || defaultForm?.name || "Malomatia QA Scorecard");
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (isEdit) {
      base44.entities.LOB.filter({ project_id: project.id }).then((rows) => {
        const seen = new Set();
        const existing = (rows || []).filter((l) => {
          const key = (l.name || "").toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }).map((l) => ({ id: l.id, name: l.name }));
        setLobs(existing);
        setExistingLobNames(existing.map((l) => l.name.toLowerCase()));
      });
    }
  }, [isEdit, project.id]);

  const addLob = (val) => {
    const n = (val ?? lobInput).trim();
    if (!n || lobs.some((l) => l.name.toLowerCase() === n.toLowerCase())) return;
    setLobs([...lobs, { name: n }]);
    setLobInput("");
  };
  const addTt = (val) => {
    const n = (val ?? ttInput).trim();
    if (!n || tts.some((t) => t.name.toLowerCase() === n.toLowerCase())) return;
    setTts([...tts, { name: n }]);
    setTtInput("");
  };

  const normalizeScoring = (s) => ({
    basePass: Number(s.base_pass ?? s.basePass ?? 100),
    baseFail: Number(s.base_fail ?? s.baseFail ?? 30),
    softskillPenalty: Number(s.softskill_penalty ?? s.softskillPenalty ?? 5),
    softskillFailThreshold: Number(s.softskill_fail_threshold ?? s.softskillFailThreshold ?? 4),
  });

  const importExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const out = await parseScorecardExcel(file);
      const fName = out.form_name || file.name.replace(/\.[^.]+$/, "");
      const normScoring = normalizeScoring(out.scoring || scoring);
      const sections = (out.sections || []).map((s) => ({
        ...s,
        attributes: (s.attributes || []).map((a) => ({ ...a, id: a.id || slug(a.name) })),
      }));
      const structure = {
        sections,
        scoring: normScoring,
        formulas: out.formulas || [],
        metadata_fields: out.metadata_fields || [],
        metadata_options: out.metadata_options || {},
        glossary: out.glossary || {},
      };

      const form = await base44.entities.EvaluationForm.create({
        name: fName,
        description: "Imported from Excel",
        status: "active",
        current_version: "1.0",
      });
      await base44.entities.EvaluationFormVersion.create({
        form_id: form.id,
        version: "1.0",
        structure,
        active: true,
        import_warnings: out.warnings || [],
      });

      setFormId(form.id);
      setFormName(fName);
      setScoring({
        base_pass: normScoring.basePass,
        base_fail: normScoring.baseFail,
        softskill_penalty: normScoring.softskillPenalty,
        softskill_fail_threshold: normScoring.softskillFailThreshold,
      });
      const totalAttrs = sections.reduce((sum, s) => sum + (s.attributes || []).length, 0);
      alert(`Scorecard "${fName}" imported successfully!\n\n• Sections: ${sections.length}\n• Total Attributes: ${totalAttrs}${out.warnings?.length ? "\n• Notes: " + out.warnings.join("; ") : ""}`);
      await logAudit({
        action: "Scorecard uploaded (project)",
        module: "Projects",
        record_id: form.id,
        new_value: { sections: sections.length, attributes: totalAttrs },
      });
    } catch (err) {
      alert("Import failed: " + (err.message || err));
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const addCategory = async () => {
    const catName = prompt("Category name:");
    if (!catName) return;
    try {
      if (!formId) {
        const form = await base44.entities.EvaluationForm.create({
          name: name || "New Scorecard", description: "Manually built", status: "active", current_version: "1.0",
        });
        const structure = {
          sections: [{ name: catName, weight: 0, attributes: [] }],
          scoring: normalizeScoring(scoring),
          formulas: [],
        };
        await base44.entities.EvaluationFormVersion.create({ form_id: form.id, version: "1.0", structure, active: true, import_warnings: [] });
        setFormId(form.id);
        setFormName(form.name);
      } else {
        const versions = await base44.entities.EvaluationFormVersion.filter({ form_id: formId, active: true });
        const v = versions[0];
        if (v) {
          const structure = v.structure || {};
          const sections = [...(structure.sections || []), { name: catName, weight: 0, attributes: [] }];
          await base44.entities.EvaluationFormVersion.update(v.id, { structure: { ...structure, sections } });
        }
      }
    } catch (err) {
      alert("Add category failed: " + (err.message || err));
    }
  };

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const scoring_config = {
        base_pass: Number(scoring.base_pass) || 100,
        base_fail: Number(scoring.base_fail) || 30,
        softskill_penalty: Number(scoring.softskill_penalty) || 5,
        softskill_fail_threshold: Number(scoring.softskill_fail_threshold) || 4,
      };
      const chosenFormId = formId || defaultForm?.id || "form_1";
      let projectId = project.id;
      if (isEdit) {
        await base44.entities.Project.update(project.id, {
          name, description, status: active ? "active" : "inactive", scoring_config, evaluation_form_id: chosenFormId,
        });
        await logAudit({ action: "Project modified", module: "Projects", record_id: project.id, new_value: { name, scoring_config } });
      } else {
        const created = await base44.entities.Project.create({
          name, description, status: active ? "active" : "inactive", scoring_config, evaluation_form_id: chosenFormId,
        });
        projectId = created.id;
        await logAudit({ action: "Project created", module: "Projects", record_id: created.id, new_value: { name } });
      }
      // Create new LOBs (those without an id) for both new and existing projects.
      for (const l of lobs) {
        if (l.id) continue;
        await base44.entities.LOB.create({ project_id: projectId, name: l.name, code: "", status: "active", evaluation_form_id: chosenFormId || "" });
      }
      // If chosenFormId is set, ensure all existing LOBs in this project also have this formId
      if (chosenFormId) {
        const existingLobs = await base44.entities.LOB.filter({ project_id: projectId });
        for (const el of existingLobs) {
          if (!el.evaluation_form_id) {
            await base44.entities.LOB.update(el.id, { evaluation_form_id: chosenFormId });
          }
        }
      }
      // Create / link transaction types to this project.
      for (const t of tts) {
        let tt = (await base44.entities.TransactionType.filter({ name: t.name }))[0];
        if (!tt) {
          tt = await base44.entities.TransactionType.create({ name: t.name, code: "", status: "active" });
        }
        const link = await base44.entities.ProjectTransactionType.filter({ project_id: projectId, transaction_type_id: tt.id });
        if (!link || link.length === 0) {
          await base44.entities.ProjectTransactionType.create({ project_id: projectId, transaction_type_id: tt.id, evaluation_form_id: formId || "" });
        }
      }
      if (formId) {
        const versions = await base44.entities.EvaluationFormVersion.filter({ form_id: formId, active: true });
        const v = versions[0];
        if (v) {
          const structure = v.structure || {};
          await base44.entities.EvaluationFormVersion.update(v.id, { structure: { ...structure, scoring: normalizeScoring(scoring_config) } });
        }
      }
      onSaved();
      onClose();
    } catch (err) {
      alert("Save failed: " + (err.message || err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{isEdit ? "Edit" : "New"} Project</DialogTitle></DialogHeader>
        <div className="space-y-5">
          <div className="space-y-3">
            <div><Label>Project Name *</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Project name" /></div>
            <div><Label>Description</Label><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" /></div>
            <div className="flex items-center gap-2">
              <Checkbox checked={active} onCheckedChange={(v) => setActive(v === true)} id="proj-active" />
              <Label htmlFor="proj-active" className="cursor-pointer">Project is active</Label>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2"><Layers size={16} className="text-slate-500" /><Label>LOB (Lines of Business)</Label></div>
            <div className="flex gap-2">
              <Input value={lobInput} onChange={(e) => setLobInput(e.target.value)} placeholder="Add LOB"
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLob(); } }} />
              <Button type="button" variant="outline" onClick={() => addLob()}><Plus size={14} className="mr-1" /> Add</Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LOB_PRESETS.map((p) => (
                <button key={p} type="button" onClick={() => addLob(p)} className="text-xs px-2 py-1 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50">+ {p}</button>
              ))}
            </div>
            {lobs.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {lobs.map((l, idx) => (
                  <span key={l.id || ("lob_" + idx)} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-indigo-50 text-indigo-700">{l.name}
                    <button type="button" onClick={() => setLobs(lobs.filter((_, i) => i !== idx))}><X size={12} /></button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2"><Tag size={16} className="text-slate-500" /><Label>Transaction Types</Label></div>
            <div className="flex gap-2">
              <Input value={ttInput} onChange={(e) => setTtInput(e.target.value)} placeholder="Add transaction type"
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTt(); } }} />
              <Button type="button" variant="outline" onClick={() => addTt()}><Plus size={14} className="mr-1" /> Add</Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TT_PRESETS.map((p) => (
                <button key={p} type="button" onClick={() => addTt(p)} className="text-xs px-2 py-1 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50">+ {p}</button>
              ))}
            </div>
            {tts.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tts.map((t, idx) => (
                  <span key={t.id || ("tt_" + idx)} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-emerald-50 text-emerald-700">{t.name}
                    <button type="button" onClick={() => setTts(tts.filter((_, i) => i !== idx))}><X size={12} /></button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label className="font-semibold text-slate-800">Scoring Configuration</Label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div><Label className="text-xs text-slate-500">Base Pass</Label><Input type="number" value={scoring.base_pass} onChange={(e) => setScoring({ ...scoring, base_pass: e.target.value })} /></div>
              <div><Label className="text-xs text-slate-500">Base Fail</Label><Input type="number" value={scoring.base_fail} onChange={(e) => setScoring({ ...scoring, base_fail: e.target.value })} /></div>
              <div><Label className="text-xs text-slate-500">Softskill Penalty</Label><Input type="number" value={scoring.softskill_penalty} onChange={(e) => setScoring({ ...scoring, softskill_penalty: e.target.value })} /></div>
              <div><Label className="text-xs text-slate-500">Fail Threshold</Label><Input type="number" value={scoring.softskill_fail_threshold} onChange={(e) => setScoring({ ...scoring, softskill_fail_threshold: e.target.value })} /></div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="font-semibold text-slate-800">Scorecard Form <span className="text-rose-500">*</span></Label>
              <Button type="button" variant="outline" size="sm" disabled={importing} onClick={() => fileRef.current?.click()}>
                <Upload size={14} className="mr-1" /> {importing ? "Importing..." : "Upload Excel Scorecard"}
              </Button>
            </div>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={importExcel} className="hidden" />
            <Select value={formId || "form_1"} onValueChange={(val) => {
              setFormId(val);
              const f = forms.find((x) => x.id === val);
              if (f) setFormName(f.name);
            }}>
              <SelectTrigger>
                <SelectValue placeholder="Select scorecard" />
              </SelectTrigger>
              <SelectContent>
                {forms.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name} {f.id === "form_1" ? "(Malomatia QA Model — 17 Attributes)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-md p-2">
              <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                <FileSpreadsheet size={15} className="text-emerald-600" />
                <span>{formName || "Malomatia QA Scorecard"}</span>
              </div>
              <span className="text-[11px] text-slate-500 font-mono">Malomatia Formulas &amp; Logic</span>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!name.trim() || saving} onClick={save}>{saving ? "Saving..." : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}