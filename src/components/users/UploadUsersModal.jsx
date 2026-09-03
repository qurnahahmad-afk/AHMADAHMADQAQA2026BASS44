import React, { useState, useRef, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { ROLES, logAudit } from "@/lib/qms";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Upload, Download, CheckCircle2, AlertTriangle, FileSpreadsheet, Loader2, ArrowLeft, KeyRound, Eye, EyeOff } from "lucide-react";

const TEMPLATE_HEADERS = ["Full Name", "Email", "Role", "Project", "LOB", "Password"];
const EXAMPLE_ROW = ["John Smith", "john.smith@example.com", "Agent", "Customer Support Global", "Inbound Voice Support", "Pass@1234"];

function downloadTemplate() {
  const csv = [TEMPLATE_HEADERS.join(","), EXAMPLE_ROW.join(",")].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Users_Upload_Template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// Simple RFC 4180 CSV parser
function parseCSV(text) {
  const lines = [];
  let row = [];
  let cell = "";
  let insideQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        cell += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === '\r' || char === '\n') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      row.push(cell.trim());
      if (row.some((c) => c !== "")) {
        lines.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== "")) {
      lines.push(row);
    }
  }
  return lines;
}

export default function UploadUsersModal({ open, onClose, existingEmails = [], projects = [], onCompleted }) {
  const [step, setStep] = useState("upload"); // upload | review | saving | success
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [failCount, setFailCount] = useState(0);
  const [showPasswords, setShowPasswords] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (open) {
      setStep("upload");
      setRows([]);
      setFileName("");
      setError("");
      setBusy(false);
      setSavedCount(0);
      setFailCount(0);
      setShowPasswords(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }, [open]);

  const validRows = rows.filter((r) => r._valid);
  const invalidRows = rows.filter((r) => !r._valid);

  const processParsedData = (rawList, sourceFileName) => {
    if (!Array.isArray(rawList) || rawList.length === 0) {
      setError("No data rows found in the file. Please use the approved template.");
      setBusy(false);
      return;
    }

    const seen = new Set();
    const parsed = rawList.map((r, i) => {
      const full_name = String(r.full_name || r["Full Name"] || r.name || "").trim();
      const email = String(r.email || r["Email"] || "").trim();
      const role = String(r.role || r["Role"] || "").trim();
      const project_name = String(r.project || r["Project"] || r.project_name || r["Project Name"] || "").trim();
      const lob = String(r.lob || r["LOB"] || "").trim();
      let password = String(r.password || r["Password"] || "").trim();
      if (!password) {
        password = "TempPass123!";
      }

      const errs = [];
      if (!full_name) errs.push("Full Name is required");
      if (!email) errs.push("Email is required");
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.push("Invalid email format");
      else if (existingEmails.map(e => e.toLowerCase()).includes(email.toLowerCase())) errs.push("Email already exists in the system");
      else if (seen.has(email.toLowerCase())) errs.push("Duplicate email in this file");
      else seen.add(email.toLowerCase());

      if (!role) {
        errs.push("Role is required");
      } else if (!ROLES.some((rr) => rr.toLowerCase() === role.toLowerCase())) {
        errs.push(`Role must be one of: ${ROLES.join(", ")}`);
      }

      if (project_name && projects.length > 0 && !projects.some((p) => p.name.toLowerCase() === project_name.toLowerCase())) {
        errs.push(`Project "${project_name}" not found`);
      }

      if (password.length < 4) {
        errs.push("Password must be at least 4 characters");
      }

      // Format role name cleanly to match canonical ROLES
      const matchedRole = ROLES.find((rr) => rr.toLowerCase() === role.toLowerCase()) || role;

      return {
        row: i + 2,
        full_name,
        email,
        role: matchedRole,
        project_name,
        lob,
        password,
        _errors: errs,
        _valid: errs.length === 0,
      };
    });

    setRows(parsed);
    setFileName(sourceFileName);
    setStep("review");
    setBusy(false);
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");

    try {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith(".csv") || file.type === "text/csv" || file.type === "application/vnd.ms-excel") {
        const text = await file.text();
        const csvLines = parseCSV(text);
        if (csvLines.length < 2) {
          setError("CSV file is empty or missing data rows.");
          setBusy(false);
          return;
        }

        const headers = csvLines[0].map((h) => h.trim().toLowerCase());
        const fnIdx = headers.findIndex((h) => h.includes("full") || h === "name");
        const emIdx = headers.findIndex((h) => h.includes("email"));
        const roIdx = headers.findIndex((h) => h.includes("role"));
        const prIdx = headers.findIndex((h) => h.includes("project"));
        const lbIdx = headers.findIndex((h) => h.includes("lob"));
        const pwIdx = headers.findIndex((h) => h.includes("pass"));

        const dataObjects = csvLines.slice(1).map((cols) => ({
          full_name: fnIdx >= 0 ? cols[fnIdx] : cols[0] || "",
          email: emIdx >= 0 ? cols[emIdx] : cols[1] || "",
          role: roIdx >= 0 ? cols[roIdx] : cols[2] || "",
          project_name: prIdx >= 0 ? cols[prIdx] : cols[3] || "",
          lob: lbIdx >= 0 ? cols[lbIdx] : cols[4] || "",
          password: pwIdx >= 0 ? cols[pwIdx] : cols[5] || "",
        }));

        processParsedData(dataObjects, file.name);
        return;
      }

      // For .xlsx/.xls files, attempt base44 function extraction or upload
      try {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        const response = await base44.functions.invoke("extractUsersUpload", { file_url });
        const result = response?.data ?? response;
        const raw = Array.isArray(result?.output) ? result.output : (Array.isArray(result?.users) ? result.users : []);
        if (raw.length > 0) {
          processParsedData(raw, file.name);
          return;
        }
      } catch (fnErr) {
        console.warn("Base44 file extraction fallback:", fnErr);
      }

      // Text fallback if binary read fails
      const text = await file.text();
      const csvLines = parseCSV(text);
      if (csvLines.length >= 2) {
        const dataObjects = csvLines.slice(1).map((cols) => ({
          full_name: cols[0] || "",
          email: cols[1] || "",
          role: cols[2] || "",
          project_name: cols[3] || "",
          lob: cols[4] || "",
          password: cols[5] || "",
        }));
        processParsedData(dataObjects, file.name);
      } else {
        setError("Could not parse file. Please upload a standard CSV file using the template format.");
        setBusy(false);
      }
    } catch (err) {
      setError("Failed to read the file: " + (err.message || "Unknown error"));
      setBusy(false);
    }
  };

  const save = async () => {
    setStep("saving");
    let ok = 0;
    let fail = 0;
    let lobs = [];
    try {
      lobs = await base44.entities.LOB.list();
    } catch (e) {
      lobs = [];
    }

    for (const r of validRows) {
      try {
        const proj = projects.find((p) => p.name.toLowerCase() === r.project_name.toLowerCase());
        const lob =
          proj && r.lob
            ? lobs.find((l) => l.project_id === proj.id && l.name.toLowerCase() === r.lob.toLowerCase())
            : null;

        const effectivePassword = r.password || "TempPass123!";

        // Register password in active credentials engine
        await base44.auth.setUserPassword(r.email, effectivePassword);

        try {
          await base44.users.inviteUser(r.email, r.role.toLowerCase() === "administrator" ? "admin" : "user");
        } catch (e) {
          /* optional invite */
        }

        await base44.entities.UserProfile.create({
          user_id: r.email,
          full_name: r.full_name,
          email: r.email,
          role: r.role,
          password: effectivePassword,
          password_updated: new Date().toISOString(),
          project_ids: proj ? [proj.id] : [],
          lob_ids: lob ? [lob.id] : [],
          permissions: [],
          status: "active",
        });
        ok++;
      } catch (e) {
        fail++;
      }
    }

    await logAudit({
      action: "Users bulk uploaded",
      module: "Users",
      new_value: { total: validRows.length, ok, fail, template_version: "v2_with_passwords" },
    });

    setSavedCount(ok);
    setFailCount(fail);
    setStep("success");
    onCompleted?.();
  };

  const close = () => {
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-4xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <Upload size={18} className="text-emerald-600" /> Upload Users
          </DialogTitle>
        </DialogHeader>

        {/* Step 1: Upload */}
        {step === "upload" && (
          <div className="space-y-5">
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-4">
              <div className="flex items-start gap-3">
                <FileSpreadsheet size={20} className="text-emerald-600 mt-0.5 shrink-0" />
                <div className="flex-1">
                  <div className="text-sm font-semibold text-slate-800">Approved Users Upload Template</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Download the template, fill in your team roster with active credentials, then upload the completed CSV file.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {TEMPLATE_HEADERS.map((h) => (
                      <span key={h} className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-100/70 text-emerald-800 border border-emerald-200">
                        {h}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500 mt-2">
                    Passwords provided in the file will be set as active immediately for instant login.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={downloadTemplate} className="border-emerald-300 text-emerald-800 hover:bg-emerald-100 shrink-0">
                  <Download size={14} className="mr-1" /> Download Template
                </Button>
              </div>
            </div>

            <div
              className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center cursor-pointer hover:border-emerald-500 hover:bg-emerald-50/30 transition-colors"
              onClick={() => fileRef.current?.click()}
            >
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" onChange={handleFile} className="hidden" />
              {busy ? (
                <div className="flex flex-col items-center gap-2 text-slate-500">
                  <Loader2 size={26} className="animate-spin text-emerald-600" />
                  <span className="text-sm font-medium">Parsing and validating user roster…</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-500">
                  <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 mb-1">
                    <Upload size={24} />
                  </div>
                  <span className="text-sm font-medium text-slate-800">Click to select CSV / Excel file</span>
                  <span className="text-xs text-slate-400">Supported formats: .csv, .xlsx, .xls</span>
                </div>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Review */}
        {step === "review" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="text-sm text-slate-600">
                <span className="font-semibold text-slate-800">{fileName}</span> — {rows.length} rows parsed
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPasswords(!showPasswords)}
                  className="text-xs text-slate-600"
                >
                  {showPasswords ? <EyeOff size={13} className="mr-1" /> : <Eye size={13} className="mr-1" />}
                  {showPasswords ? "Hide Passwords" : "Show Passwords"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setStep("upload")}>
                  <ArrowLeft size={14} className="mr-1" /> Choose another file
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-sm">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium text-xs">
                <CheckCircle2 size={14} /> {validRows.length} valid
              </span>
              {invalidRows.length > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-medium text-xs">
                  <AlertTriangle size={14} /> {invalidRows.length} with errors
                </span>
              )}
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden shadow-xs">
              <div className="overflow-x-auto max-h-[42vh] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500 uppercase z-10 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 text-left w-8">#</th>
                      <th className="py-2.5 px-3 text-left">Full Name</th>
                      <th className="py-2.5 px-3 text-left">Email</th>
                      <th className="py-2.5 px-3 text-left">Role</th>
                      <th className="py-2.5 px-3 text-left">Project</th>
                      <th className="py-2.5 px-3 text-left">LOB</th>
                      <th className="py-2.5 px-3 text-left">Password</th>
                      <th className="py-2.5 px-3 text-left">Status / Errors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.row} className={`border-t border-slate-100 ${r._valid ? "" : "bg-rose-50/40"}`}>
                        <td className="py-2 px-3 text-slate-400 font-mono text-xs">{r.row}</td>
                        <td className="py-2 px-3 text-slate-800 font-medium">{r.full_name || "—"}</td>
                        <td className="py-2 px-3 text-slate-600">{r.email || "—"}</td>
                        <td className="py-2 px-3">
                          <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{r.role || "—"}</span>
                        </td>
                        <td className="py-2 px-3 text-slate-600">{r.project_name || "—"}</td>
                        <td className="py-2 px-3 text-slate-600">{r.lob || "—"}</td>
                        <td className="py-2 px-3 font-mono text-xs text-slate-700">
                          {showPasswords ? (
                            <span className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-slate-800">{r.password}</span>
                          ) : (
                            <span className="text-slate-400">••••••••</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          {r._valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 text-xs font-medium">
                              <CheckCircle2 size={13} /> Active & Ready
                            </span>
                          ) : (
                            <ul className="text-xs text-rose-600 list-disc pl-4 space-y-0.5">
                              {r._errors.map((er, i) => (
                                <li key={i}>{er}</li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {invalidRows.length > 0 && (
              <p className="text-xs text-slate-500">
                Rows with errors will be skipped. Only the {validRows.length} valid row{validRows.length === 1 ? "" : "s"} will be activated and saved.
              </p>
            )}
          </div>
        )}

        {/* Step 3: Success */}
        {step === "success" && (
          <div className="py-6 flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600">
              <CheckCircle2 size={32} />
            </div>
            <h3 className="text-lg font-semibold text-slate-900">Upload Completed Successfully</h3>
            <p className="text-sm text-slate-600 max-w-md">
              <span className="font-bold text-emerald-600">{savedCount}</span> user account{savedCount === 1 ? "" : "s"} and active password credentials were created and saved.
              {failCount > 0 && (
                <>
                  {" "}
                  <span className="text-rose-600 font-medium">({failCount} failed to save).</span>
                </>
              )}
            </p>
            <div className="mt-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-600 flex items-center gap-2">
              <KeyRound size={15} className="text-emerald-600 shrink-0" />
              <span>Users can immediately log in using their email and uploaded password.</span>
            </div>
          </div>
        )}

        <DialogFooter>
          {step === "upload" && <Button variant="outline" onClick={close}>Cancel</Button>}
          {step === "review" && (
            <>
              <Button variant="outline" onClick={() => setStep("upload")}>Back</Button>
              <Button onClick={save} disabled={validRows.length === 0} className="bg-emerald-600 hover:bg-emerald-700">
                <CheckCircle2 size={16} className="mr-1" /> Save &amp; Activate Users ({validRows.length})
              </Button>
            </>
          )}
          {step === "saving" && (
            <Button disabled className="bg-emerald-600">
              <Loader2 size={16} className="mr-1 animate-spin" /> Activating accounts &amp; saving…
            </Button>
          )}
          {step === "success" && <Button onClick={close} className="bg-emerald-600 hover:bg-emerald-700">Done</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
