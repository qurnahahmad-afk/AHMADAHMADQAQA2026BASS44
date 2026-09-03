import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useGlossary } from "@/lib/GlossaryContext";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission, logAudit } from "@/lib/qms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Trash2, Pencil, ChevronDown, ChevronRight } from "lucide-react";
import ProjectModal from "@/components/projects/ProjectModal";
import { resilientAll, usePolledData } from "@/lib/dataLoading";

export default function Projects() {
  const { term } = useGlossary();
  const { profile } = useProfile();
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [forms, setForms] = useState([]);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(null);
  const [modal, setModal] = useState(null);
  const [lobModal, setLobModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    try {
      const [p, l, f] = await resilientAll([
        base44.entities.Project.list("-created_date", 200),
        base44.entities.LOB.list("-created_date", 500),
        base44.entities.EvaluationForm.filter({ status: "active" }),
      ]);
      setProjects(Array.isArray(p) ? p : []);
      setLobs(Array.isArray(l) ? l : []);
      setForms(Array.isArray(f) ? f : []);
    } catch (e) {
      console.warn("Projects load error", e);
    }
  };

  usePolledData(load);

  const canEdit = hasPermission(profile, "Create Project");

  const filtered = projects.filter((p) => p.name?.toLowerCase().includes(search.toLowerCase()));

  const saveLob = async (data) => {
    try {
      if (lobModal?.id) {
        await base44.entities.LOB.update(lobModal.id, data);
        await logAudit({ action: "LOB modified", module: "Projects", record_id: lobModal.id, new_value: data });
      } else {
        const created = await base44.entities.LOB.create(data);
        await logAudit({ action: "LOB created", module: "Projects", record_id: created.id, new_value: data });
      }
      setLobModal(null);
      await load();
    } catch (e) {
      alert("Failed to save LOB: " + (e.message || e));
    }
  };

  const deleteLob = async (lob) => {
    if (!confirm(`Delete LOB "${lob.name}"? This action cannot be undone.`)) return;
    try {
      await base44.entities.LOB.delete(lob.id);
      await logAudit({ action: "LOB deleted", module: "Projects", record_id: lob.id, previous_value: { name: lob.name } });
      await load();
    } catch (e) {
      alert("Failed to delete LOB: " + (e.message || e));
    }
  };

  const removeProject = async (p) => {
    setDeleting(true);
    try {
      // Delete associated LOBs first
      const projectLobs = lobs.filter((l) => l.project_id === p.id);
      if (projectLobs.length) await base44.entities.LOB.deleteMany({ project_id: p.id });
      await base44.entities.Project.delete(p.id);
      await logAudit({ action: "Project deleted", module: "Projects", record_id: p.id, previous_value: { name: p.name } });
      setDeleteTarget(null);
      load();
    } catch (e) {
      console.error("delete failed", e);
      alert("Failed to delete project: " + (e.message || e));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{term("PROJECT")}s</h1>
          <p className="text-sm text-slate-500">Manage projects, {term("LOB")}s and evaluation form assignments.</p>
        </div>
        {canEdit && (
          <Button onClick={() => setModal({})}><Plus size={16} className="mr-1" /> New {term("PROJECT")}</Button>
        )}
      </div>

      <div className="relative max-w-sm">
        <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search projects..." className="pl-9" />
      </div>

      <div className="space-y-3">
        {filtered.map((p) => {
          const projectLobs = lobs.filter((l) => l.project_id === p.id);
          const isOpen = expanded === p.id;
          return (
            <div key={p.id} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="flex items-center gap-3 p-4">
                <button onClick={() => setExpanded(isOpen ? null : p.id)} className="text-slate-400 hover:text-slate-700">
                  {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                </button>
                <div className="flex-1">
                  <div className="font-semibold text-slate-900">{p.name}</div>
                  <div className="text-xs text-slate-500">{p.description || "No description"}</div>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full ${p.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{p.status}</span>
                <span className="text-xs text-slate-400">{projectLobs.length} {term("LOB")}s</span>
                {canEdit && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setModal(p)}><Pencil size={14} /></Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(p)}><Trash2 size={14} className="text-rose-500" /></Button>
                  </div>
                )}
              </div>
              {isOpen && (
                <div className="border-t border-slate-100 p-4 bg-slate-50">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-semibold text-slate-700">{term("LOB")}s</h4>
                    {canEdit && <Button size="sm" variant="outline" onClick={() => setLobModal({ project_id: p.id })}><Plus size={14} className="mr-1" /> Add {term("LOB")}</Button>}
                  </div>
                  <div className="space-y-2">
                    {projectLobs.map((l) => {
                      const form = forms.find((f) => f.id === l.evaluation_form_id);
                      return (
                        <div key={l.id} className="flex items-center gap-3 bg-white rounded-lg border border-slate-200 p-3">
                          <div className="flex-1">
                            <div className="font-medium text-slate-800 text-sm">{l.name} <span className="text-slate-400 text-xs">({l.code})</span></div>
                            <div className="text-xs text-slate-500">Form: {form?.name || "— Not assigned —"}</div>
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${l.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{l.status}</span>
                          {canEdit && (
                            <div className="flex gap-1">
                              <Button variant="ghost" size="sm" onClick={() => setLobModal(l)}><Pencil size={13} /></Button>
                              <Button variant="ghost" size="sm" onClick={() => deleteLob(l)}><Trash2 size={13} className="text-rose-500" /></Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {projectLobs.length === 0 && <div className="text-sm text-slate-400 py-2">No {term("LOB")}s yet.</div>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && <div className="text-center text-slate-400 py-12">No projects found.</div>}
      </div>

      {modal && (
        <ProjectModal project={modal} forms={forms} onClose={() => setModal(null)} onSaved={load} />
      )}
      {lobModal && (
        <LobModal lob={lobModal} forms={forms} onClose={() => setLobModal(null)} onSave={saveLob} />
      )}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {term("PROJECT")}</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete "{deleteTarget?.name}"? This will also delete all associated {term("LOB")}s. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => removeProject(deleteTarget)} disabled={deleting}>
              {deleting ? "Deleting..." : "Delete Permanently"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LobModal({ lob, forms, onClose, onSave }) {
  const [name, setName] = useState(lob.name || "");
  const [code, setCode] = useState(lob.code || "");
  const [description, setDescription] = useState(lob.description || "");
  const [evaluation_form_id, setForm] = useState(lob.evaluation_form_id || "");
  const [status, setStatus] = useState(lob.status || "active");
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>{lob.id ? "Edit" : "New"} LOB</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>LOB Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label>LOB Code</Label><Input value={code} onChange={(e) => setCode(e.target.value)} /></div>
          <div><Label>Description</Label><Input value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div><Label>Assigned Evaluation Form</Label>
            <Select value={evaluation_form_id} onValueChange={setForm}><SelectTrigger><SelectValue placeholder="— Not assigned —" /></SelectTrigger><SelectContent>
              {forms.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
            </SelectContent></Select>
          </div>
          <div><Label>Status</Label>
            <Select value={status} onValueChange={setStatus}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
              <SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent></Select>
          </div>
        </div>
        <DialogFooter><Button onClick={() => onSave({ project_id: lob.project_id, name, code, description, evaluation_form_id, status })}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}