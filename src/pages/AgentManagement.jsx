import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, logAudit, notifyUser } from "@/lib/qms";
import { resilientAll, usePolledData } from "@/lib/dataLoading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Upload, Search, FileSpreadsheet, Trash2, Plus, Pencil, KeyRound, Copy, Check, EyeOff, Eye, Lock, UserX, AlertTriangle, RefreshCw } from "lucide-react";
import UploadUsersModal from "@/components/users/UploadUsersModal";

const TEMPLATE_HEADERS = ["Full Name", "Email", "Role", "Project", "LOB", "Password"];
const EXAMPLE_ROW = ["John Agent", "john.agent@example.com", "Agent", "Customer Support Global", "Inbound Voice Support", "Pass@1234"];

export default function AgentManagement() {
  const { profile } = useProfile();
  const [agents, setAgents] = useState([]);
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [search, setSearch] = useState("");
  const [fLob, setFLob] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [modal, setModal] = useState(null);
  const [resetPassModal, setResetPassModal] = useState(null);
  const [deleteAgentModal, setDeleteAgentModal] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const load = async () => {
    const [a, p, l] = await resilientAll([
      base44.entities.UserProfile.filter({ role: "Agent" }),
      base44.entities.Project.filter({ status: "active" }),
      base44.entities.LOB.filter({ status: "active" }),
    ]);
    setAgents(a || []); setProjects(p || []); setLobs(l || []);
  };
  const { loading } = usePolledData(load);

  const canManage = hasPermission(profile, "Manage Users");

  const filtered = agents.filter((a) => {
    if (fLob && !a.lob_ids?.includes(fLob)) return false;
    if (fStatus && a.status !== fStatus) return false;
    if (search) {
      const q = search.toLowerCase();
      return a.full_name?.toLowerCase().includes(q) || a.email?.toLowerCase().includes(q) || a.employee_code?.toLowerCase().includes(q);
    }
    return true;
  });

  const projectName = (a) => (a.project_ids || []).map((id) => projects.find((p) => p.id === id)?.name).filter(Boolean).join(", ") || "—";
  const lobName = (a) => (a.lob_ids || []).map((id) => lobs.find((l) => l.id === id)?.name).filter(Boolean).join(", ") || "—";

  const downloadTemplate = () => {
    const csv = [TEMPLATE_HEADERS.join(","), EXAMPLE_ROW.join(",")].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "Agents_Upload_Template.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  const dataClearance = async () => {
    setClearing(true);
    try {
      const inactive = agents.filter((a) => a.status === "inactive");
      for (const a of inactive) await base44.entities.UserProfile.delete(a.id);
      await logAudit({ action: "Data clearance", module: "Agents", new_value: { removed: inactive.length } });
      setClearOpen(false); load();
    } catch (e) { alert("Clearance failed: " + (e.message || e)); }
    finally { setClearing(false); }
  };

  const handleDeleteAgent = async () => {
    if (!deleteAgentModal) return;
    setDeleting(true);
    try {
      await base44.entities.UserProfile.delete(deleteAgentModal.id);
      await logAudit({
        action: "Agent deleted",
        module: "Agents",
        record_id: deleteAgentModal.id,
        previous_value: {
          full_name: deleteAgentModal.full_name,
          email: deleteAgentModal.email,
        },
      });
      setDeleteAgentModal(null);
      load();
    } catch (e) {
      alert("Failed to delete agent: " + (e.message || e));
    } finally {
      setDeleting(false);
    }
  };

  const toggleStatus = async (a) => {
    const status = a.status === "active" ? "inactive" : "active";
    await base44.entities.UserProfile.update(a.id, { status });
    await logAudit({ action: status === "active" ? "Agent activated" : "Agent deactivated", module: "Agents", record_id: a.id, previous_value: { status: a.status }, new_value: { status } });
    load();
  };

  const saveAgent = async (data) => {
    if (modal?.id) {
      const updates = { full_name: data.full_name, employee_code: data.employee_code, project_ids: data.project_ids || [], lob_ids: data.lob_ids || [] };
      if (data.password) {
        updates.password = data.password;
        updates.password_updated = new Date().toISOString();
        await base44.auth.setUserPassword(modal.email, data.password);
      }
      await base44.entities.UserProfile.update(modal.id, updates);
      await logAudit({ action: "Agent edited", module: "Agents", record_id: modal.id, new_value: updates });
    } else {
      const effectivePassword = data.password || "TempPass123!";
      await base44.auth.setUserPassword(data.email, effectivePassword);

      try { await base44.users.inviteUser(data.email, "user"); } catch (e) { /* may already exist */ }
      const allUsers = await base44.entities.User.list();
      const acct = allUsers.find((x) => x.email === data.email);
      const created = await base44.entities.UserProfile.create({
        user_id: acct?.id || data.email,
        full_name: data.full_name,
        email: data.email,
        employee_code: data.employee_code,
        role: "Agent",
        password: effectivePassword,
        password_updated: new Date().toISOString(),
        project_ids: data.project_ids || [],
        lob_ids: data.lob_ids || [],
        permissions: [],
        status: "active",
      });
      await logAudit({ action: "Agent created", module: "Agents", record_id: created.id, new_value: data });
      if (acct) await notifyUser(acct.id, "Account Created", `Welcome ${data.full_name}, your agent account has been created.`, "user", created.id, "UserProfile");
    }
    setModal(null); load();
  };

  if (loading && !agents.length) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" /></div>;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Agent Management</h1>
          <p className="text-sm text-slate-500">{filtered.length} of {agents.length} agents</p>
        </div>
        {canManage && (
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={() => setClearOpen(true)}><Trash2 size={16} className="mr-1" /> Data Clearance</Button>
            <Button variant="outline" onClick={downloadTemplate}><FileSpreadsheet size={16} className="mr-1" /> Download Template</Button>
            <Button className="bg-[#10897C] hover:bg-[#0c6f64]" onClick={() => setImportOpen(true)}><Upload size={16} className="mr-1" /> Upload Excel / CSV</Button>
            <Button className="bg-[#10897C] hover:bg-[#0c6f64]" onClick={() => setModal({})}><Plus size={16} className="mr-1" /> Add Agent</Button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email, code..." className="pl-9" />
        </div>
        <Select value={fLob} onValueChange={setFLob}>
          <SelectTrigger className="w-40 h-9"><SelectValue placeholder="All LOBs" /></SelectTrigger>
          <SelectContent>{lobs.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={fStatus} onValueChange={setFStatus}>
          <SelectTrigger className="w-40 h-9"><SelectValue placeholder="All Status" /></SelectTrigger>
          <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent>
        </Select>
        {(fLob || fStatus || search) && <Button variant="link" onClick={() => { setFLob(""); setFStatus(""); setSearch(""); }} className="text-[#10897C]">Clear</Button>}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                <th className="py-3 px-4">Agent</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Employee Code</th>
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">LOB</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                  <td className="py-2.5 px-4 font-medium text-slate-800">{a.full_name}</td>
                  <td className="py-2.5 px-4 text-slate-600">{a.email}</td>
                  <td className="py-2.5 px-4 text-slate-600 font-mono text-xs">{a.employee_code || "—"}</td>
                  <td className="py-2.5 px-4 text-slate-600">{projectName(a)}</td>
                  <td className="py-2.5 px-4 text-slate-600">{lobName(a)}</td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2">
                      <Switch checked={a.status === "active"} onCheckedChange={() => toggleStatus(a)} disabled={!canManage} />
                      <span className={`text-xs ${a.status === "active" ? "text-emerald-700 font-medium" : "text-slate-400"}`}>
                        {a.status === "active" ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {canManage && (
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Reset Password" onClick={() => setResetPassModal(a)}>
                          <KeyRound size={14} className="text-amber-600" />
                        </Button>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Edit Agent" onClick={() => setModal(a)}>
                          <Pencil size={14} className="text-slate-600" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 hover:bg-rose-50"
                          title="Delete Agent"
                          onClick={() => setDeleteAgentModal(a)}
                        >
                          <Trash2 size={14} className="text-rose-600" />
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-slate-400">No agents found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {modal && <AgentModal agent={modal} projects={projects} lobs={lobs} onClose={() => setModal(null)} onSave={saveAgent} />}

      {resetPassModal && (
        <ResetPasswordDialog
          user={resetPassModal}
          onClose={() => setResetPassModal(null)}
          onCompleted={load}
        />
      )}

      {/* Delete Agent Confirmation Dialog */}
      <Dialog open={!!deleteAgentModal} onOpenChange={(o) => { if (!o) setDeleteAgentModal(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <UserX size={20} /> Delete Agent
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-slate-700">
              Are you sure you want to permanently delete agent <strong className="text-slate-900">{deleteAgentModal?.full_name}</strong> (<span className="font-mono text-xs">{deleteAgentModal?.email}</span>)?
            </p>
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5 text-xs text-rose-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>This action will permanently delete this agent account and credential records. This cannot be undone.</span>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteAgentModal(null)} disabled={deleting}>Cancel</Button>
            <Button variant="destructive" onClick={handleDeleteAgent} disabled={deleting}>
              {deleting ? "Deleting..." : "Permanently Delete Agent"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UploadUsersModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingEmails={agents.map((a) => (a.email || "").toLowerCase())}
        projects={projects}
        onCompleted={load}
      />

      <Dialog open={clearOpen} onOpenChange={setClearOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Data Clearance</DialogTitle></DialogHeader>
          <DialogDescription>This permanently removes {agents.filter((a) => a.status === "inactive").length} inactive agent record(s). Active agents are not affected. This cannot be undone.</DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={clearing} onClick={dataClearance}>{clearing ? "Clearing..." : "Clear Inactive"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AgentModal({ agent, projects, lobs, onClose, onSave }) {
  const [full_name, setFn] = useState(agent.full_name || "");
  const [email, setEmail] = useState(agent.email || "");
  const [employee_code, setCode] = useState(agent.employee_code || "");
  const [projectId, setProjectId] = useState(agent.project_ids?.[0] || "");
  const [lobId, setLobId] = useState(agent.lob_ids?.[0] || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const projectLobs = lobs.filter((l) => l.project_id === projectId);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{agent.id ? "Edit" : "Add"} Agent</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Full Name</Label><Input value={full_name} onChange={(e) => setFn(e.target.value)} placeholder="e.g. Alex Johnson" /></div>
          <div><Label>Email</Label><Input value={email} disabled={!!agent.id} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="agent@example.com" /></div>
          <div><Label>Employee Code</Label><Input value={employee_code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. AGT-1002" /></div>
          <div><Label>Project</Label>
            <Select value={projectId} onValueChange={(v) => { setProjectId(v); setLobId(""); }}><SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger><SelectContent>
              {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent></Select>
          </div>
          <div><Label>LOB</Label>
            <Select value={lobId} onValueChange={setLobId} disabled={!projectLobs.length}><SelectTrigger><SelectValue placeholder={!projectLobs.length ? "Select project first" : "Select LOB"} /></SelectTrigger><SelectContent>
              {projectLobs.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
            </SelectContent></Select>
          </div>

          <div>
            <Label>{agent.id ? "Update Password (Optional)" : "Password"}</Label>
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={agent.id ? "Leave blank to keep existing password" : "Enter password or default will be assigned"}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {agent.id ? "Enter a new password to immediately update agent login access." : "If left empty, a temporary password (TempPass123!) will be activated."}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-[#10897C] hover:bg-[#0c6f64]"
            disabled={!full_name || !email}
            onClick={() => onSave({ full_name, email, employee_code, password, project_ids: projectId ? [projectId] : [], lob_ids: lobId ? [lobId] : [] })}
          >
            Save Agent
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({ user, onClose, onCompleted }) {
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(true);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%";
    let pass = "";
    for (let i = 0; i < 10; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(pass);
  };

  React.useEffect(() => {
    generatePassword();
  }, []);

  const handleCopy = () => {
    if (newPassword) {
      navigator.clipboard.writeText(newPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSave = async () => {
    if (!newPassword || newPassword.length < 4) {
      alert("Password must be at least 4 characters long.");
      return;
    }
    setSaving(true);
    try {
      await base44.auth.setUserPassword(user.email, newPassword);
      await logAudit({
        action: "Agent password reset",
        module: "Agents",
        record_id: user.id,
        new_value: { email: user.email, updated_by_admin: true },
      });
      alert(`Password successfully updated and activated for ${user.full_name} (${user.email}).`);
      onClose();
      onCompleted?.();
    } catch (e) {
      alert("Failed to reset password: " + (e.message || e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <KeyRound size={18} className="text-amber-600" /> Reset Password — {user.full_name}
          </DialogTitle>
          <DialogDescription>
            Set a new active password for <span className="font-semibold text-slate-800">{user.email}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div>
            <Label className="text-xs font-semibold text-slate-700">New Password</Label>
            <div className="relative mt-1 flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="font-mono text-sm pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={handleCopy} className="shrink-0" title="Copy to clipboard">
                {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                <span className="ml-1 text-xs">{copied ? "Copied" : "Copy"}</span>
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <Button type="button" variant="ghost" size="sm" onClick={generatePassword} className="text-xs text-indigo-600">
              <RefreshCw size={12} className="mr-1" /> Generate Random Password
            </Button>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 flex items-start gap-2">
            <Lock size={15} className="mt-0.5 shrink-0 text-amber-600" />
            <span>The agent will be able to log in immediately using this active password.</span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving || !newPassword} className="bg-amber-600 hover:bg-amber-700 text-white">
            {saving ? "Saving..." : "Set & Activate Password"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
