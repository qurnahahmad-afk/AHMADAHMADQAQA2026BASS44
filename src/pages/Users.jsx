import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { ROLES, PERMISSION_GROUPS, hasPermission, getDefaultPermissions, logAudit, notifyUser } from "@/lib/qms";
import { resilientAll, usePolledData } from "@/lib/dataLoading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Upload, Search, Pencil, Shield, Mail, FileSpreadsheet, Trash2, Eye, KeyRound, Plus, Save, Copy, Check, EyeOff, Lock, UserX, AlertTriangle, RefreshCw } from "lucide-react";
import UploadUsersModal from "@/components/users/UploadUsersModal";

const AVATAR_COLORS = ["bg-rose-500", "bg-orange-500", "bg-amber-500", "bg-emerald-500", "bg-teal-500", "bg-sky-500", "bg-indigo-500", "bg-violet-500", "bg-fuchsia-500", "bg-pink-500"];
const colorFor = (name) => { const n = (name || "?").toUpperCase().charCodeAt(0) || 0; return AVATAR_COLORS[n % AVATAR_COLORS.length]; };
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "—");
const TEMPLATE_HEADERS = ["Full Name", "Email", "Role", "Project", "LOB", "Password"];
const EXAMPLE_ROW = ["John Smith", "john.smith@example.com", "Agent", "Customer Support Global", "Inbound Voice Support", "Pass@1234"];

export default function Users() {
  const { profile } = useProfile();
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [roles, setRoles] = useState([]);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [permModal, setPermModal] = useState(null);
  const [viewModal, setViewModal] = useState(null);
  const [resetPassModal, setResetPassModal] = useState(null);
  const [deleteUserModal, setDeleteUserModal] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [tab, setTab] = useState("users");
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [resending, setResending] = useState(null);
  const [roleModal, setRoleModal] = useState(null);

  const load = async () => {
    const [u, p, r] = await resilientAll([
      base44.entities.UserProfile.list("-created_date", 500),
      base44.entities.Project.filter({ status: "active" }),
      base44.entities.Role.list(),
    ]);
    setUsers(u || []);
    setProjects(p || []);
    setRoles(r || []);
  };

  usePolledData(load);

  const canManage = hasPermission(profile, "Manage Users");

  const filtered = users.filter((u) =>
    u.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  );
  const pendingInvites = users.filter((u) => !u.last_login);
  const inactiveCount = users.filter((u) => u.status === "inactive").length;

  const downloadTemplate = () => {
    const csv = [TEMPLATE_HEADERS.join(","), EXAMPLE_ROW.join(",")].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Users_Upload_Template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const dataClearance = async () => {
    setClearing(true);
    try {
      const inactive = users.filter((u) => u.status === "inactive");
      if (inactive.length) await base44.entities.UserProfile.deleteMany({ status: "inactive" });
      await logAudit({ action: "Data clearance", module: "Users", new_value: { removed: inactive.length } });
      setClearOpen(false);
      load();
    } catch (e) {
      alert("Clearance failed: " + (e.message || e));
    } finally {
      setClearing(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteUserModal) return;
    setDeleting(true);
    try {
      await base44.entities.UserProfile.delete(deleteUserModal.id);
      await logAudit({
        action: "User deleted",
        module: "Users",
        record_id: deleteUserModal.id,
        previous_value: {
          full_name: deleteUserModal.full_name,
          email: deleteUserModal.email,
          role: deleteUserModal.role,
        },
      });
      setDeleteUserModal(null);
      load();
    } catch (e) {
      alert("Failed to delete user: " + (e.message || e));
    } finally {
      setDeleting(false);
    }
  };

  const saveUser = async (data) => {
    if (modal?.id) {
      const roleChanged = modal.role !== data.role;
      const updates = {
        full_name: data.full_name,
        role: data.role,
        project_ids: data.project_ids || [],
        lob_ids: data.lob_ids || [],
      };
      if (data.password) {
        updates.password = data.password;
        updates.password_updated = new Date().toISOString();
        await base44.auth.setUserPassword(modal.email, data.password);
      }
      if (roleChanged) {
        updates.permissions = getDefaultPermissions(data.role);
      }
      await base44.entities.UserProfile.update(modal.id, updates);
      await logAudit({ action: "User edited", module: "Users", record_id: modal.id, new_value: updates });
    } else {
      let inviteError = null;
      try {
        await base44.users.inviteUser(data.email, data.role === "Administrator" ? "admin" : "user");
      } catch (e) { inviteError = e; }
      
      const effectivePassword = data.password || "TempPass123!";
      await base44.auth.setUserPassword(data.email, effectivePassword);

      const allUsers = await base44.entities.User.list();
      const acct = allUsers.find((x) => x.email === data.email);
      const created = await base44.entities.UserProfile.create({
        user_id: acct?.id || data.email,
        full_name: data.full_name,
        email: data.email,
        role: data.role,
        password: effectivePassword,
        password_updated: new Date().toISOString(),
        project_ids: data.project_ids || [],
        lob_ids: data.lob_ids || [],
        permissions: getDefaultPermissions(data.role),
        status: "active",
      });
      
      const verified = await base44.entities.UserProfile.get(created.id);
      const assignedRole = verified?.role || data.role;
      const roleMatch = assignedRole === data.role;
      await logAudit({ action: "User created", module: "Users", record_id: created.id, new_value: { ...data, role_verified: roleMatch } });
      if (acct) await notifyUser(acct.id, "Account Created", `Welcome ${data.full_name}, your account has been created with role: ${data.role}.`, "user", created.id, "UserProfile");
      
      const msg = inviteError
        ? `User profile created with role: ${data.role}.\nPassword set and active.\n(Note: Email invite service returned: ${inviteError.message || inviteError})`
        : `User account created successfully for ${data.email}.\nRole assigned: ${data.role}\nPassword active and ready for login.`;
      alert(msg);
    }
    setModal(null);
    load();
  };

  const resendInvite = async (u) => {
    setResending(u.id);
    try {
      const verified = await base44.entities.UserProfile.get(u.id);
      const currentRole = verified?.role || u.role;
      if (currentRole !== u.role) {
        await base44.entities.UserProfile.update(u.id, { role: u.role, permissions: getDefaultPermissions(u.role) });
      }
      await base44.users.inviteUser(u.email, u.role === "Administrator" ? "admin" : "user");
      await logAudit({ action: "Invite resent", module: "Users", record_id: u.id, new_value: { email: u.email, role: u.role, role_verified: currentRole === u.role } });
      alert(`Invitation re-sent to ${u.email}.\nRole: ${u.role}\nPermissions: ${getDefaultPermissions(u.role).length} permissions.`);
    } catch (e) {
      alert(`Failed to re-send invite: ${e.message || "Unknown error"}`);
    }
    setResending(null);
  };

  const toggleStatus = async (u) => {
    const status = u.status === "active" ? "inactive" : "active";
    await base44.entities.UserProfile.update(u.id, { status });
    await logAudit({ action: status === "active" ? "User activated" : "User deactivated", module: "Users", record_id: u.id, previous_value: { status: u.status }, new_value: { status } });
    load();
  };

  const savePermissions = async (perms, projectIds) => {
    await base44.entities.UserProfile.update(permModal.id, { permissions: perms, project_ids: projectIds });
    await logAudit({ action: "Permission changed", module: "Users", record_id: permModal.id, new_value: { permissions: perms, project_ids: projectIds } });
    setPermModal(null);
    load();
  };

  const getRolePerms = (r) => {
    const saved = roles.find((x) => x.name === r);
    return saved?.permissions?.length ? saved.permissions : getDefaultPermissions(r);
  };

  const saveRole = async (roleName, perms) => {
    const existing = roles.find((r) => r.name === roleName);
    if (existing) {
      await base44.entities.Role.update(existing.id, { permissions: perms });
    } else {
      await base44.entities.Role.create({ name: roleName, permissions: perms, is_system: true });
    }
    const roleUsers = users.filter((u) => u.role === roleName);
    if (roleUsers.length) {
      await base44.entities.UserProfile.bulkUpdate(roleUsers.map((u) => ({ id: u.id, permissions: perms })));
    }
    await logAudit({ action: "Role permissions updated", module: "Users", new_value: { role: roleName, permissions: perms } });
    setRoleModal(null);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">User Management</h1>
          <p className="text-sm text-slate-500">{users.length} registered users</p>
        </div>
        {canManage && (
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={downloadTemplate}><FileSpreadsheet size={16} className="mr-1" /> Template</Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}><Upload size={16} className="mr-1" /> Upload Users</Button>
            <Button variant="outline" onClick={() => setTab("invitations")}><Mail size={16} className="mr-1" /> Invitations</Button>
            <Button variant="outline" onClick={() => setClearOpen(true)}><Trash2 size={16} className="mr-1" /> Data Clearance</Button>
            <Button variant="outline" onClick={() => setTab("roles")}><Shield size={16} className="mr-1" /> Roles</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => setModal({})}><Plus size={16} className="mr-1" /> Add User</Button>
          </div>
        )}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="roles">Role Permissions</TabsTrigger>
          <TabsTrigger value="invitations">Invitations</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="space-y-4">
          <div className="relative max-w-sm">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email..." className="pl-9" />
          </div>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((u) => {
                    const isMe = u.user_id && profile?.user_id && u.user_id === profile.user_id;
                    return (
                      <tr key={u.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className={`w-8 h-8 rounded-full ${colorFor(u.full_name)} text-white flex items-center justify-center text-sm font-semibold`}>{(u.full_name || "?").charAt(0).toUpperCase()}</div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-slate-800">{u.full_name}</span>
                              {isMe && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 font-medium">You</span>}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{u.email}</td>
                        <td className="py-2.5 px-4"><span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">{u.role}</span></td>
                        <td className="py-2.5 px-4">
                          <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${u.status === "active" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-50 text-slate-500 border-slate-200"}`}>{u.status === "active" ? "Active" : "Inactive"}</span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-500">{fmtDate(u.created_date)}</td>
                        <td className="py-2.5 px-4">
                          {canManage && (
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Reset Password" onClick={() => setResetPassModal(u)}>
                                <KeyRound size={14} className="text-amber-600" />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Resend Invite" onClick={() => resendInvite(u)} disabled={resending === u.id}>
                                <Mail size={14} className="text-slate-600" />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Edit User" onClick={() => setModal(u)}>
                                <Pencil size={14} className="text-slate-600" />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="View Details" onClick={() => setViewModal(u)}>
                                <Eye size={14} className="text-slate-600" />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Permissions & Projects" onClick={() => setPermModal(u)}>
                                <Shield size={14} className="text-indigo-600" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0"
                                title={u.status === "active" ? "Deactivate" : "Activate"}
                                onClick={() => toggleStatus(u)}
                              >
                                <RefreshCw size={13} className="text-slate-500" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 hover:bg-rose-50"
                                title="Delete User"
                                onClick={() => setDeleteUserModal(u)}
                              >
                                <Trash2 size={14} className="text-rose-600" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-slate-400">No users found.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="roles" className="space-y-4">
          <p className="text-xs text-slate-500">Click a role to edit its default permissions. Administrators have all permissions. Individual user permissions can be customized via the Permissions action.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ROLES.filter((r) => r !== "Administrator").map((r) => {
              const rolePerms = getRolePerms(r);
              return (
                <div key={r} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center text-white">
                      <Shield size={16} />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800">{r}</div>
                      <div className="text-xs text-slate-500">{rolePerms.length} permissions</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-3">
                    {rolePerms.slice(0, 4).map((p) => <span key={p} className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600">{p}</span>)}
                    {rolePerms.length > 4 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">+{rolePerms.length - 4} more</span>}
                  </div>
                  <Button size="sm" variant="outline" className="w-full" onClick={() => setRoleModal({ role: r, perms: rolePerms })}><Pencil size={13} className="mr-1" /> Edit Role</Button>
                </div>
              );
            })}
          </div>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                  <th className="py-3 px-4">Permission</th>
                  {ROLES.map((r) => <th key={r} className="py-3 px-4 whitespace-nowrap">{r}</th>)}
                </tr>
              </thead>
              <tbody>
                {Object.entries(PERMISSION_GROUPS).map(([group, list]) => (
                  <React.Fragment key={group}>
                    <tr className="bg-slate-50/60"><td colSpan={ROLES.length + 1} className="py-2 px-4 text-xs font-semibold text-slate-500 uppercase">{group}</td></tr>
                    {list.map((p) => (
                      <tr key={p} className="border-b border-slate-100">
                        <td className="py-2 px-4 text-slate-700">{p}</td>
                        {ROLES.map((r) => (
                          <td key={r} className="py-2 px-4 text-center">{getRolePerms(r).includes(p) ? <span className="text-emerald-600">✓</span> : <span className="text-slate-300">—</span>}</td>
                        ))}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="invitations" className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-200 bg-slate-50">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Sent</th>
                  <th className="py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pendingInvites.map((u) => (
                  <tr key={u.id} className="border-b border-slate-100">
                    <td className="py-2.5 px-4 font-medium text-slate-800">{u.full_name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{u.email}</td>
                    <td className="py-2.5 px-4"><span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{u.role}</span></td>
                    <td className="py-2.5 px-4 text-slate-500">{fmtDate(u.created_date)}</td>
                    <td className="py-2.5 px-4">{canManage && <Button variant="outline" size="sm" onClick={() => resendInvite(u)} disabled={resending === u.id}><Mail size={14} className="mr-1" /> Resend</Button>}</td>
                  </tr>
                ))}
                {pendingInvites.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-slate-400">No pending invitations.</td></tr>}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      {modal && <UserModal user={modal} projects={projects} onClose={() => setModal(null)} onSave={saveUser} />}
      {permModal && <PermissionModal user={permModal} projects={projects} onClose={() => setPermModal(null)} onSave={savePermissions} />}
      {viewModal && <UserViewModal user={viewModal} projects={projects} onClose={() => setViewModal(null)} />}
      {roleModal && <RoleModal roleData={roleModal} onClose={() => setRoleModal(null)} onSave={saveRole} />}
      {resetPassModal && <ResetPasswordDialog user={resetPassModal} onClose={() => setResetPassModal(null)} onCompleted={load} />}

      {/* Delete User Confirmation Dialog */}
      <Dialog open={!!deleteUserModal} onOpenChange={(o) => { if (!o) setDeleteUserModal(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <UserX size={20} /> Delete User
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-slate-700">
              Are you sure you want to permanently delete user <strong className="text-slate-900">{deleteUserModal?.full_name}</strong> (<span className="font-mono text-xs">{deleteUserModal?.email}</span>)?
            </p>
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5 text-xs text-rose-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>This action will permanently delete their account credentials, assigned roles, and profile permissions. This cannot be undone.</span>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteUserModal(null)} disabled={deleting}>Cancel</Button>
            <Button variant="destructive" onClick={handleDeleteUser} disabled={deleting}>
              {deleting ? "Deleting..." : "Permanently Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UploadUsersModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingEmails={users.map((u) => (u.email || "").toLowerCase())}
        projects={projects}
        onCompleted={load}
      />

      <Dialog open={clearOpen} onOpenChange={setClearOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Data Clearance</DialogTitle></DialogHeader>
          <DialogDescription>This permanently removes {inactiveCount} inactive user profile record(s). Active users are not affected. This cannot be undone.</DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={clearing || inactiveCount === 0} onClick={dataClearance}>{clearing ? "Clearing..." : "Clear Inactive"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function UserModal({ user, projects, onClose, onSave }) {
  const [full_name, setFn] = useState(user.full_name || "");
  const [email, setEmail] = useState(user.email || "");
  const [role, setRole] = useState(user.role || "Agent");
  const [projectId, setProjectId] = useState(user.project_ids?.[0] || "");
  const [lobId, setLobId] = useState(user.lob_ids?.[0] || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [lobs, setLobs] = useState([]);

  useEffect(() => {
    if (projectId) {
      base44.entities.LOB.filter({ project_id: projectId }).then(setLobs).catch(() => setLobs([]));
    } else {
      setLobs([]);
      setLobId("");
    }
  }, [projectId]);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{user.id ? "Edit" : "Add"} User</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Full Name</Label><Input value={full_name} onChange={(e) => setFn(e.target.value)} placeholder="e.g. Sarah Jenkins" /></div>
          <div><Label>Email</Label><Input value={email} disabled={!!user.id} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="user@example.com" /></div>
          <div><Label>Role</Label>
            <Select value={role} onValueChange={setRole}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
              {ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
            </SelectContent></Select>
          </div>
          <div><Label>Project Name</Label>
            <Select value={projectId} onValueChange={setProjectId}><SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger><SelectContent>
              {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent></Select>
          </div>
          <div><Label>LOB</Label>
            <Select value={lobId} onValueChange={setLobId} disabled={lobs.length === 0}><SelectTrigger><SelectValue placeholder={lobs.length === 0 ? "Select project first" : "Select LOB"} /></SelectTrigger><SelectContent>
              {lobs.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
            </SelectContent></Select>
          </div>

          <div>
            <Label>{user.id ? "Update Password (Optional)" : "Password"}</Label>
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={user.id ? "Leave empty to keep current password" : "Enter password or default will be assigned"}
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
              {user.id ? "Enter a new password to immediately update user login access." : "If left empty, a temporary password (TempPass123!) will be activated."}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-emerald-600 hover:bg-emerald-700"
            disabled={!full_name || !email}
            onClick={() => onSave({ full_name, email, role, password, project_ids: projectId ? [projectId] : [], lob_ids: lobId ? [lobId] : [] })}
          >
            Save User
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

  useEffect(() => {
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
        action: "User password reset",
        module: "Users",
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
            Set a new active password for <span className="font-semibold text-slate-800">{user.email}</span>. The user will be able to log in immediately with this password.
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
              <RefreshCw size={12} className="mr-1" /> Generate New Random Password
            </Button>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 flex items-start gap-2">
            <Lock size={15} className="mt-0.5 shrink-0 text-amber-600" />
            <span>Make sure to share this new password securely with the user so they can access their account.</span>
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

function UserViewModal({ user, projects, onClose }) {
  const [lobs, setLobs] = useState([]);
  useEffect(() => {
    if (user.project_ids?.length) {
      base44.entities.LOB.filter({ project_id: user.project_ids[0] }).then(setLobs).catch(() => setLobs([]));
    }
  }, [user]);
  const userProjects = (user.project_ids || []).map((id) => projects.find((p) => p.id === id)).filter(Boolean);
  const userLob = lobs.find((l) => user.lob_ids?.includes(l.id));
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>User Details</DialogTitle></DialogHeader>
        <div className="flex items-center gap-3 mb-2">
          <div className={`w-12 h-12 rounded-full ${colorFor(user.full_name)} text-white flex items-center justify-center text-xl font-semibold`}>{(user.full_name || "?").charAt(0).toUpperCase()}</div>
          <div>
            <div className="font-semibold text-slate-800">{user.full_name}</div>
            <div className="text-sm text-slate-500">{user.email}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><Label className="text-xs text-slate-500">Role</Label><div><span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{user.role}</span></div></div>
          <div><Label className="text-xs text-slate-500">Status</Label><div><span className={`text-xs px-2 py-0.5 rounded-full border ${user.status === "active" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-50 text-slate-500 border-slate-200"}`}>{user.status === "active" ? "Active" : "Inactive"}</span></div></div>
          <div><Label className="text-xs text-slate-500">Projects</Label><div className="text-slate-700">{userProjects.map((p) => p.name).join(", ") || "—"}</div></div>
          <div><Label className="text-xs text-slate-500">LOB</Label><div className="text-slate-700">{userLob?.name || "—"}</div></div>
          <div><Label className="text-xs text-slate-500">Created</Label><div className="text-slate-700">{fmtDate(user.created_date)}</div></div>
          <div><Label className="text-xs text-slate-500">Password Updated</Label><div className="text-slate-700">{user.password_updated ? fmtDate(user.password_updated) : "At setup"}</div></div>
        </div>
        <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PermissionModal({ user, projects, onClose, onSave }) {
  const [perms, setPerms] = useState(user.permissions?.length ? user.permissions : getDefaultPermissions(user.role));
  const [project_ids, setPids] = useState(user.project_ids || []);
  const toggle = (p) => setPerms((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));
  const toggleProj = (id) => setPids((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Permissions & Projects — {user.full_name}</DialogTitle></DialogHeader>
        <div>
          <Label>Project Access</Label>
          <div className="mt-1 grid grid-cols-2 gap-2 border border-slate-200 rounded-lg p-2 mb-4">
            {projects.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={project_ids.includes(p.id)} onCheckedChange={() => toggleProj(p.id)} />
                {p.name}
              </label>
            ))}
          </div>
          <Label>Permissions</Label>
          <div className="mt-1 space-y-4">
            {Object.entries(PERMISSION_GROUPS).map(([group, list]) => (
              <div key={group} className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs font-semibold text-slate-500 uppercase mb-2">{group}</div>
                <div className="grid grid-cols-2 gap-2">
                  {list.map((p) => (
                    <label key={p} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={perms.includes(p)} onCheckedChange={() => toggle(p)} />
                      {p}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <DialogFooter><Button onClick={() => onSave(perms, project_ids)}>Save Permissions</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoleModal({ roleData, onClose, onSave }) {
  const [perms, setPerms] = useState(roleData.perms || []);
  const toggle = (p) => setPerms((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));
  const toggleGroup = (list) => {
    const allIn = list.every((p) => perms.includes(p));
    setPerms((x) => allIn ? x.filter((p) => !list.includes(p)) : [...new Set([...x, ...list])]);
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Role — {roleData.role}</DialogTitle>
          <DialogDescription>Select the default permissions for this role. Changes will apply to users with this role who don't have custom permissions.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {Object.entries(PERMISSION_GROUPS).map(([group, list]) => {
            const allIn = list.every((p) => perms.includes(p));
            return (
              <div key={group} className="border border-slate-200 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-semibold text-slate-500 uppercase">{group}</div>
                  <button onClick={() => toggleGroup(list)} className={`text-xs px-2 py-0.5 rounded-full ${allIn ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-500"}`}>
                    {allIn ? "Clear all" : "Select all"}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {list.map((p) => (
                    <label key={p} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={perms.includes(p)} onCheckedChange={() => toggle(p)} />
                      {p}
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave(roleData.role, perms)}><Save size={14} className="mr-1" /> Save Role</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
