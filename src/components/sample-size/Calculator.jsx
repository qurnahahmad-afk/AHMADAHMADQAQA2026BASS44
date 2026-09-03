import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Calculator as CalculatorIcon, Save, CheckCircle2, Info } from "lucide-react";
import { calculateSampleSize, CONFIDENCE_LEVELS, PRECISION_OPTIONS, getMonthYear, getRecommendedPrecision } from "@/lib/sampleSize";
import { logAudit } from "@/lib/qms";

export default function Calculator({ projects, lobs, onSaved }) {
  const [projectId, setProjectId] = useState("");
  const [lobId, setLobId] = useState("");
  const [managerName, setManagerName] = useState("");
  const [populationSize, setPopulationSize] = useState("");
  const [hpd, setHpd] = useState(25);
  const [precision, setPrecision] = useState(4);
  const [confidence, setConfidence] = useState(95);
  const [monitoringType, setMonitoringType] = useState("Standard");
  const [sampleSize, setSampleSize] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const availableLobs = lobs.filter((l) => !projectId || l.project_id === projectId);

  useEffect(() => {
    if (populationSize && precision && confidence) {
      const n = calculateSampleSize(populationSize, precision, confidence, hpd);
      setSampleSize(n);
    } else {
      setSampleSize(null);
    }
    setSaved(false);
  }, [populationSize, precision, confidence, hpd]);

  const project = projects.find((p) => p.id === projectId);
  const lob = availableLobs.find((l) => l.id === lobId);
  const recommendedPrecision = getRecommendedPrecision(hpd);

  const save = async () => {
    if (!projectId || !lobId || sampleSize == null) return;
    setSaving(true);
    try {
      const { month, year } = getMonthYear(new Date());
      const rec = await base44.entities.SampleSizeCalculation.create({
        project_id: projectId,
        project_name: project?.name || "",
        lob_id: lobId,
        lob_name: lob?.name || "",
        manager_name: managerName,
        population_size: Number(populationSize) || 0,
        hpd: Number(hpd) || 0,
        precision: Number(precision),
        degree_of_confidence: Number(confidence),
        sample_size: sampleSize,
        month,
        year,
        monitoring_type: monitoringType,
        confirmed: true,
      });
      await logAudit({ action: "Sample Size Calculated", module: "Sample Size", record_id: rec.id, new_value: { project: project?.name, lob: lob?.name, sample_size: sampleSize } });
      setSaved(true);
      setSaving(false);
      if (onSaved) onSaved();
    } catch (e) {
      alert("Failed to save: " + (e.message || e));
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><CalculatorIcon size={18} className="text-indigo-600" /> Sample Size Calculator (COPC Standard)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-start gap-2 text-sm text-blue-800">
          <Info size={16} className="mt-0.5 shrink-0" />
          <div>
            <strong>COPC Sample Size for Mean Data.</strong> Populate the fields below to calculate the required sample size using the COPC formula with finite population correction.
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <Label>Project *</Label>
            <Select value={projectId} onValueChange={(v) => { setProjectId(v); setLobId(""); }}>
              <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
              <SelectContent>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>LOB *</Label>
            <Select value={lobId} onValueChange={setLobId} disabled={!projectId}>
              <SelectTrigger><SelectValue placeholder={projectId ? "Select LOB" : "Select project first"} /></SelectTrigger>
              <SelectContent>
                {availableLobs.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Manager Name</Label>
            <Input value={managerName} onChange={(e) => setManagerName(e.target.value)} placeholder="Manager name" />
          </div>
          <div>
            <Label>Population Size (N) *</Label>
            <Input type="number" value={populationSize} onChange={(e) => setPopulationSize(e.target.value)} placeholder="e.g. 9496" />
            <p className="text-xs text-slate-400 mt-1">Total count of transactions/occurrences</p>
          </div>
          <div>
            <Label>Historical Proportion Defective % (HPD)</Label>
            <Input type="number" value={hpd} onChange={(e) => setHpd(Number(e.target.value))} placeholder="e.g. 25" min={0} max={50} />
            <p className="text-xs text-slate-400 mt-1">Max 50%. Percent of defects from historical data.</p>
          </div>
          <div>
            <Label>Monitoring Type</Label>
            <Select value={monitoringType} onValueChange={setMonitoringType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Standard">Standard</SelectItem>
                <SelectItem value="Enhanced">Enhanced</SelectItem>
                <SelectItem value="Targeted">Targeted</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Precision %</Label>
            <Select value={String(precision)} onValueChange={(v) => setPrecision(Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PRECISION_OPTIONS.map((p) => <SelectItem key={p} value={String(p)}>{p}%</SelectItem>)}
              </SelectContent>
            </Select>
            {recommendedPrecision !== precision && (
              <p className="text-xs text-amber-600 mt-1">COPC guideline for HPD={hpd}%: use {recommendedPrecision}%</p>
            )}
          </div>
          <div>
            <Label>Degree of Confidence %</Label>
            <Select value={String(confidence)} onValueChange={(v) => setConfidence(Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CONFIDENCE_LEVELS.map((c) => <SelectItem key={c} value={String(c)}>{c}%</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-400 mt-1">Most researchers use 95%.</p>
          </div>
        </div>

        {sampleSize != null && (
          <div className="bg-gradient-to-r from-indigo-50 to-violet-50 rounded-xl p-4 border border-indigo-200 flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="text-sm text-slate-600">Calculated Sample Size (n)</div>
              <div className="text-3xl font-bold text-indigo-700">{sampleSize}</div>
              <div className="text-xs text-slate-500 mt-1">
                N={populationSize || 0}, HPD={hpd}%, precision={precision}%, confidence={confidence}%
              </div>
            </div>
            {saved ? (
              <div className="flex items-center gap-2 text-emerald-600 font-medium">
                <CheckCircle2 size={24} /> Saved!
              </div>
            ) : (
              <Button onClick={save} disabled={saving || !projectId || !lobId} className="bg-indigo-600 hover:bg-indigo-700">
                <Save size={16} className="mr-1" /> {saving ? "Saving..." : "Confirm & Save"}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}