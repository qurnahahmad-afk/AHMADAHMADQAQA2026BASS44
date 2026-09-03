import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { usePolledData } from "@/lib/dataLoading";
import { useProfile } from "@/lib/UserProfileContext";
import { Code as CodeIcon, FilePlus, Trash2, Copy, Check, Folder, File } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose,
} from "@/components/ui/dialog";

const LANG_BY_EXT = { jsx: "jsx", js: "js", ts: "ts", tsx: "tsx", json: "json", jsonc: "json", css: "css", html: "html", md: "md" };

const getExt = (path) => path.split(".").pop()?.toLowerCase() || "";
const getLang = (path) => LANG_BY_EXT[getExt(path)] || "text";
const getCategory = (path) => path.split("/")[0] || "root";

export default function CodePage() {
  const { profile } = useProfile();
  const isAdmin = profile?.role === "Administrator";
  const [files, setFiles] = useState([]);
  const [selectedPath, setSelectedPath] = useState(null);
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newPath, setNewPath] = useState("");
  const [newContent, setNewContent] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const list = await base44.entities.CodeFile.list("-created_date", 500);
    setFiles(list || []);
    if (!selectedPath && list?.length) setSelectedPath(list[0].path);
  };
  const { loading } = usePolledData(load);

  const grouped = useMemo(() => {
    const filtered = search
      ? files.filter((f) => f.path.toLowerCase().includes(search.toLowerCase()))
      : files;
    const map = {};
    filtered.forEach((f) => {
      const cat = f.category || getCategory(f.path);
      if (!map[cat]) map[cat] = [];
      map[cat].push(f);
    });
    Object.values(map).forEach((arr) => arr.sort((a, b) => a.path.localeCompare(b.path)));
    return Object.keys(map).sort().map((cat) => ({ category: cat, files: map[cat] }));
  }, [files, search]);

  const selected = files.find((f) => f.path === selectedPath);

  const copyContent = () => {
    if (!selected) return;
    navigator.clipboard.writeText(selected.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSave = async () => {
    if (!newPath.trim()) return;
    setSaving(true);
    try {
      const existing = files.find((f) => f.path === newPath.trim());
      if (existing) {
        await base44.entities.CodeFile.update(existing.id, { content: newContent, category: getCategory(newPath.trim()) });
      } else {
        await base44.entities.CodeFile.create({
          path: newPath.trim(),
          content: newContent,
          category: getCategory(newPath.trim()),
          language: getLang(newPath.trim()),
        });
      }
      setAddOpen(false);
      setNewPath("");
      setNewContent("");
      setSelectedPath(newPath.trim());
      load();
    } catch (e) {
      console.error(e);
    }
    setSaving(false);
  };

  const handleDelete = async (path) => {
    const file = files.find((f) => f.path === path);
    if (!file) return;
    await base44.entities.CodeFile.delete(file.id);
    if (selectedPath === path) setSelectedPath(null);
    load();
  };

  const openEdit = (file) => {
    setNewPath(file.path);
    setNewContent(file.content);
    setAddOpen(true);
  };

  const openNew = () => {
    setNewPath("");
    setNewContent("");
    setAddOpen(true);
  };

  if (loading && !files.length) {
    return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" /></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent flex items-center gap-2">
            <CodeIcon className="text-indigo-500" size={26} /> Project Code
          </h1>
          <p className="text-sm text-slate-500">{files.length} files stored in the system</p>
        </div>
        {isAdmin && (
          <Button onClick={openNew} className="bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-600 hover:to-violet-600">
            <FilePlus size={16} /> Add File
          </Button>
        )}
      </div>

      <div className="flex flex-col lg:flex-row gap-4 h-[calc(100vh-220px)] min-h-[500px]">
        {/* File Tree */}
        <div className="w-full lg:w-72 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-3 border-b border-slate-200">
            <Input
              placeholder="Search files..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 text-sm"
            />
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-3">
            {grouped.length === 0 && (
              <div className="text-center text-sm text-slate-400 py-8">No files found</div>
            )}
            {grouped.map(({ category, files: catFiles }) => (
              <div key={category}>
                <div className="flex items-center gap-1.5 px-2 py-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  <Folder size={13} /> {category}
                </div>
                <div className="space-y-0.5">
                  {catFiles.map((f) => (
                    <div
                      key={f.id}
                      className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-sm cursor-pointer transition-colors ${
                        selectedPath === f.path
                          ? "bg-indigo-50 text-indigo-700 font-medium"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                      onClick={() => setSelectedPath(f.path)}
                    >
                      <File size={13} className="shrink-0 text-slate-400" />
                      <span className="truncate flex-1">{f.path.split("/").pop()}</span>
                      {isAdmin && (
                        <div className="hidden group-hover:flex items-center gap-0.5">
                          <button
                            onClick={(e) => { e.stopPropagation(); openEdit(f); }}
                            className="p-0.5 hover:text-indigo-600"
                            title="Edit"
                          >
                            <FilePlus size={12} />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDelete(f.path); }}
                            className="p-0.5 hover:text-red-500"
                            title="Delete"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Code Viewer */}
        <div className="flex-1 bg-[hsl(224,47%,11%)] rounded-xl shadow-lg overflow-hidden flex flex-col">
          {selected ? (
            <>
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-white/5">
                <div className="flex items-center gap-2 text-sm text-slate-200 font-mono">
                  <File size={14} className="text-indigo-400" />
                  {selected.path}
                </div>
                <button
                  onClick={copyContent}
                  className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white px-2 py-1 rounded hover:bg-white/10 transition-colors"
                >
                  {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="flex-1 overflow-auto">
                <pre className="text-xs leading-relaxed font-mono p-4 text-slate-200 whitespace-pre">
                  <code>{selected.content}</code>
                </pre>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-500">
              <div className="text-center">
                <CodeIcon size={48} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm">Select a file to view its code</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>{files.find((f) => f.path === newPath) ? "Edit File" : "Add File"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 px-1 overflow-y-auto flex-1">
            <div>
              <Label className="text-xs">File Path</Label>
              <Input
                placeholder="e.g. src/pages/Home.jsx"
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
                disabled={!!files.find((f) => f.path === newPath)}
                className="mt-1 font-mono text-sm"
              />
            </div>
            <div>
              <Label className="text-xs">Content</Label>
              <Textarea
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                className="mt-1 font-mono text-xs min-h-[300px] resize-none"
                placeholder="Paste file content here..."
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button onClick={handleSave} disabled={saving || !newPath.trim()} className="bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-600 hover:to-violet-600">
              {saving ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}