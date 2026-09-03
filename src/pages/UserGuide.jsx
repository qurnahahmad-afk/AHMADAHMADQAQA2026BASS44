import React, { useState, useMemo } from "react";
import { useProfile } from "@/lib/UserProfileContext";
import { BookOpen, ChevronDown, Search, Hash } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ROLES } from "@/lib/qms";
import { USER_GUIDE_SECTIONS, ROLE_GUIDES } from "@/lib/userGuideContent";

export default function UserGuide() {
  const { profile } = useProfile();
  const [role, setRole] = useState(profile?.role || "Agent");
  const [openId, setOpenId] = useState(null);
  const [query, setQuery] = useState("");

  const roleGuide = ROLE_GUIDES[role] || ROLE_GUIDES["Agent"];

  const filtered = useMemo(() => {
    if (!query.trim()) return USER_GUIDE_SECTIONS;
    const q = query.toLowerCase();
    return USER_GUIDE_SECTIONS.filter((s) =>
      s.title.toLowerCase().includes(q) ||
      s.overview.toLowerCase().includes(q) ||
      s.steps.some((st) => st.toLowerCase().includes(q)) ||
      (s.notes || "").toLowerCase().includes(q)
    );
  }, [query]);

  const scrollTo = (id) => {
    setOpenId(id);
    setTimeout(() => {
      document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2"><BookOpen className="text-indigo-600" /> User Guide</h1>
        <p className="text-sm text-slate-500">Complete walkthrough of every feature and how it works, step by step.</p>
      </div>

      {/* Role guide */}
      <div className="bg-gradient-to-br from-indigo-50 to-violet-50 rounded-xl border border-indigo-200 p-5">
        <div className="flex items-center justify-between gap-4 flex-wrap mb-3">
          <h3 className="font-semibold text-slate-800">Your Role: {role}</h3>
          <select value={role} onChange={(e) => setRole(e.target.value)} className="text-sm border border-slate-300 rounded-md px-3 py-1.5 bg-white">
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <ul className="space-y-1.5">
          {roleGuide.map((g, i) => (
            <li key={i} className="text-sm text-slate-700 flex items-start gap-2"><span className="text-indigo-500 mt-0.5">•</span> {g}</li>
          ))}
        </ul>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search features..." className="pl-9" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[200px_1fr] gap-5">
        {/* Quick nav */}
        <div className="hidden lg:block">
          <div className="sticky top-4 space-y-0.5 max-h-[calc(100vh-120px)] overflow-y-auto pr-2">
            {filtered.map((s) => (
              <button key={s.id} onClick={() => scrollTo(s.id)} className={`w-full text-left text-sm px-2.5 py-1.5 rounded-md transition-colors flex items-center gap-1.5 ${openId === s.id ? "bg-indigo-50 text-indigo-700 font-medium" : "text-slate-600 hover:bg-slate-100"}`}>
                <Hash size={12} className="opacity-50" />
                {s.title}
              </button>
            ))}
          </div>
        </div>

        {/* Sections */}
        <div className="space-y-3">
          {filtered.map((s) => (
            <div key={s.id} id={`section-${s.id}`} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <button onClick={() => setOpenId(openId === s.id ? null : s.id)} className="w-full flex items-center justify-between p-4 text-left hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center"><s.icon size={18} /></div>
                  <div>
                    <h3 className="font-semibold text-slate-800">{s.title}</h3>
                    <p className="text-xs text-slate-500 line-clamp-1">{s.overview}</p>
                  </div>
                </div>
                <ChevronDown size={18} className={`text-slate-400 transition-transform ${openId === s.id ? "rotate-180" : ""}`} />
              </button>
              {openId === s.id && (
                <div className="px-4 pb-4 pt-1 border-t border-slate-100">
                  <p className="text-sm text-slate-600 mt-3 mb-3">{s.overview}</p>
                  <div className="text-xs font-semibold text-slate-500 uppercase mb-2">How to use — step by step</div>
                  <ol className="space-y-2">
                    {s.steps.map((st, i) => (
                      <li key={i} className="text-sm text-slate-700 flex items-start gap-2.5">
                        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold flex items-center justify-center mt-0.5">{i + 1}</span>
                        <span>{st}</span>
                      </li>
                    ))}
                  </ol>
                  {s.notes && (
                    <div className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                      <span className="font-semibold">Note: </span>{s.notes}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          {filtered.length === 0 && <div className="text-center text-slate-400 py-12">No features match your search.</div>}
        </div>
      </div>
    </div>
  );
}