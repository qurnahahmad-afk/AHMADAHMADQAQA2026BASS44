import React from "react";
import { FolderKanban, LayoutGrid } from "lucide-react";

export default function ProjectSelector({ projects, selected, onSelect }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3">
      <div className="flex items-center gap-2 mb-2.5 px-1">
        <FolderKanban size={15} className="text-indigo-500" />
        <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Select Project</span>
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        <button
          onClick={() => onSelect("")}
          className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all border ${
            selected === ""
              ? "bg-gradient-to-r from-indigo-500 to-violet-500 text-white border-transparent shadow-md shadow-indigo-500/20"
              : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50"
          }`}
        >
          <LayoutGrid size={16} />
          All Projects
        </button>
        {projects.map((p) => {
          const active = selected === p.id;
          return (
            <button
              key={p.id}
              onClick={() => onSelect(p.id)}
              className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all border ${
                active
                  ? "bg-gradient-to-r from-indigo-500 to-violet-500 text-white border-transparent shadow-md shadow-indigo-500/20"
                  : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50"
              }`}
            >
              <FolderKanban size={16} className={active ? "text-white" : "text-indigo-400"} />
              {p.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}