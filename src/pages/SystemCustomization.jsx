import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, logAudit } from "@/lib/qms";
import { usePolledData } from "@/lib/dataLoading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Sparkles, Plus } from "lucide-react";

const CHANGE_TYPES = ["Modify Existing Page", "Add New Page", "Add New Tab", "Add New Field", "Add New Button", "Add New Workflow", "Add New Report", "Add New Dashboard", "Add New Permission", "Modify Business Rule", "Add New System Setting", "Other"];
const PAGES = ["Dashboard", "Users", "Projects", "Evaluations", "Coaching", "Calibration", "Repeated Failure", "Exams", "Reports", "AI Analytics", "Administration", "Audit Logs", "System Settings"];

export default function SystemCustomization() {
  const { profile } = useProfile();
  const [requests, setRequests] = useState([]);
  const [tab, setTab] = useState("list");
  const [modal, setModal] = useState(null);

  const load = async () => {
    const rows = await base44.entities.ChangeRequest.list("-created_date", 200);
    setRequests(rows || []);
  };
  usePolledData(load);

  const analyze = async (data) => {
    // AI analysis using InvokeLLM
    const prompt = `You are analyzing a change request for a Contact Center Quality Management System.
Change Type: ${data.change_type}
Target Page: ${data.target_page || "N/A"}
Target Tab: ${data.target_tab || "N/A"}
Description: ${data.description}
Business Reason: ${data.business_reason}
Expected Result: ${data.expected_result}

Analyze this request and return JSON with:
- target_module: string
- required_ui_changes: string
- required_db_changes: string
- required_permissions: string (suggest a permission name)
- required_business_logic: string
- risk_level: "low" | "medium" | "high"
- impact_summary: string
- change_plan: string (numbered steps)
- conflicts_detected: string`;
    try {
      const res = await base44.integrations.Core.InvokeLLM({
        prompt,
        response_json_schema: {
          type: "object",
          properties: {
            target_module: { type: "string" },
            required_ui_changes: { type: "string" },
            required_db_changes: { type: "string" },
            required_permissions: { type: "string" },
            required_business_logic: { type: "string" },
            risk_level: { type: "string" },
            impact_summary: { type: "string" },
            change_plan: { type: "string" },
            conflicts_detected: { type: "string" },
          },
        },
      });
      return res;
    } catch (e) {
      return {
        target_module: data.target_page || "Unknown",
        required_ui_changes: "Manual review required",
        required_db_changes: "None identified",
        required_permissions: "VIEW_" + (data.target_page || "FEATURE").toUpperCase().replace(/\s/g, "_"),
        required_business_logic: "To be defined",
        risk_level: "medium",
        impact_summary: "AI analysis unavailable — manual review required.",
        change_plan: "1. Review request\n2. Implement changes\n3. Test\n4. Deploy",
        conflicts_detected: "None detected",
      };
    }
  };

  const submitRequest = async (data) => {
    const analysis = await analyze(data);
    const created = await base44.entities.ChangeRequest.create({
      ...data,
      requester_id: profile.user_id,
      requester_name: profile.full_name,
      ai_analysis: JSON.stringify(analysis, null, 2),
      impact_analysis: analysis.impact_summary,
      change_plan: analysis.change_plan,
      recommended_permission: analysis.required_permissions,
      risk_level: analysis.risk_level,
      status: "awaiting_approval",
    });
    await logAudit({ action: "Change request submitted", module: "System Customization", record_id: created.id, new_value: data });
    setModal(null);
    load();
  };

  const approve = async (r) => {
    await base44.entities.ChangeRequest.update(r.id, { status: "approved" });
    await logAudit({ action: "Change request approved", module: "System Customization", record_id: r.id });
    load();
  };
  const apply = async (r) => {
    await base44.entities.ChangeRequest.update(r.id, { status: "applied" });
    await logAudit({ action: "Change request applied", module: "System Customization", record_id: r.id });
    load();
  };
  const reject = async (r) => {
    await base44.entities.ChangeRequest.update(r.id, { status: "rejected" });
    await logAudit({ action: "Change request rejected", module: "System Customization", record_id: r.id });
    load();
  };
  const rollback = async (r) => {
    await base44.entities.ChangeRequest.update(r.id, { status: "rolled_back" });
    await logAudit({ action: "Change request rolled back", module: "System Customization", record_id: r.id });
    load();
  };

  if (!hasPermission(profile, "Manage System Customization")) {
    return <div className="text-center text-slate-400 py-20">You do not have permission to access System Customization.</div>;
  }

  const pending = requests.filter((r) => r.status === "awaiting_approval" || r.status === "approved");
  const applied = requests.filter((r) => r.status === "applied");

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">System Customization</h1>
          <p className="text-sm text-slate-500">AI-assisted change requests with approval workflow and rollback.</p>
        </div>
        {hasPermission(profile, "Apply System Changes") && <Button onClick={() => setModal({})}><Plus size={16} className="mr-1" /> New Change Request</Button>}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Total" value={requests.length} />
        <Stat label="Pending Approval" value={pending.length} accent="amber" />
        <Stat label="Applied" value={applied.length} accent="emerald" />
        <Stat label="High Risk" value={requests.filter((r) => r.risk_level === "high").length} accent="rose" />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="list">All Requests</TabsTrigger>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="applied">Applied</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="space-y-3">
          {(tab === "pending" ? pending : tab === "applied" ? applied : requests).map((r) => (
            <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <Sparkles size={18} className="text-indigo-600" />
                <div className="flex-1">
                  <div className="font-semibold text-slate-800">{r.change_type} — {r.target_page || "New"}</div>
                  <div className="text-xs text-slate-500">{r.description}</div>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full ${r.risk_level === "high" ? "bg-rose-50 text-rose-700" : r.risk_level === "medium" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{r.risk_level} risk</span>
                <span className={`text-xs px-2 py-1 rounded-full ${r.status === "applied" ? "bg-emerald-50 text-emerald-700" : r.status === "rejected" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{r.status.replace(/_/g, " ")}</span>
              </div>
              {r.ai_analysis && (
                <details className="mt-2 text-xs text-slate-600">
                  <summary className="cursor-pointer font-medium text-slate-700">AI Analysis & Change Plan</summary>
                  <pre className="mt-2 bg-slate-50 rounded p-2 whitespace-pre-wrap text-xs">{r.ai_analysis}</pre>
                  <div className="mt-2"><span className="font-medium">Change Plan:</span> {r.change_plan}</div>
                </details>
              )}
              <div className="mt-2 flex gap-2">
                {r.status === "awaiting_approval" && hasPermission(profile, "Apply System Changes") && <Button size="sm" variant="outline" onClick={() => approve(r)}>Approve</Button>}
                {r.status === "approved" && hasPermission(profile, "Apply System Changes") && <Button size="sm" onClick={() => apply(r)}>Apply Change</Button>}
                {r.status === "applied" && hasPermission(profile, "Rollback System Changes") && <Button size="sm" variant="outline" onClick={() => rollback(r)}>Rollback</Button>}
                {r.status === "awaiting_approval" && <Button size="sm" variant="ghost" onClick={() => reject(r)}>Reject</Button>}
              </div>
            </div>
          ))}
          {requests.length === 0 && <div className="text-center text-slate-400 py-12">No change requests yet.</div>}
        </TabsContent>
      </Tabs>

      {modal && <ChangeRequestModal onClose={() => setModal(null)} onSubmit={submitRequest} />}
    </div>
  );
}

function Stat({ label, value, accent }) {
  const color = accent === "rose" ? "text-rose-600" : accent === "amber" ? "text-amber-600" : accent === "emerald" ? "text-emerald-600" : "text-slate-900";
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="text-xs text-slate-500 uppercase">{label}</div>
      <div className={`text-2xl font-semibold mt-1 ${color}`}>{value}</div>
    </div>
  );
}

function ChangeRequestModal({ onClose, onSubmit }) {
  const [change_type, setType] = useState("Add New Field");
  const [target_page, setPage] = useState("");
  const [target_tab, setTab] = useState("");
  const [description, setDesc] = useState("");
  const [business_reason, setReason] = useState("");
  const [expected_result, setResult] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>New Change Request</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Change Type</Label><Select value={change_type} onValueChange={setType}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CHANGE_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
          {change_type !== "Add New Page" && (
            <div><Label>Target Page</Label><Select value={target_page} onValueChange={setPage}><SelectTrigger><SelectValue placeholder="Select page" /></SelectTrigger><SelectContent>{PAGES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select></div>
          )}
          <div><Label>Target Tab (optional)</Label><Input value={target_tab} onChange={(e) => setTab(e.target.value)} /></div>
          <div><Label>What do you want to change?</Label><Textarea value={description} onChange={(e) => setDesc(e.target.value)} rows={3} /></div>
          <div><Label>Business Reason</Label><Textarea value={business_reason} onChange={(e) => setReason(e.target.value)} rows={2} /></div>
          <div><Label>Expected Result</Label><Textarea value={expected_result} onChange={(e) => setResult(e.target.value)} rows={2} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!description || analyzing} onClick={async () => { setAnalyzing(true); await onSubmit({ change_type, target_page, target_tab, description, business_reason, expected_result }); setAnalyzing(false); }}>
            {analyzing ? "Analyzing..." : "Submit for Analysis"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}