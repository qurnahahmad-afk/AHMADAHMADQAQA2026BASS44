import React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { SCORECARD_ATTRIBUTES } from "@/lib/analysisEngine";

export default function AttributeFilter({ selected, setSelected }) {
  const toggle = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const all = () => setSelected(SCORECARD_ATTRIBUTES.map((a) => a.id));
  const none = () => setSelected([]);
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-sm text-slate-800">Filter by Attributes</h3>
        <div className="flex gap-3 text-xs">
          <button onClick={all} className="text-teal-700 hover:underline">Select All</button>
          <button onClick={none} className="text-slate-500 hover:underline">Clear</button>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1">
        {SCORECARD_ATTRIBUTES.map((a) => (
          <label key={a.id} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer hover:bg-slate-50 p-1.5 rounded">
            <Checkbox checked={selected.includes(a.id)} onCheckedChange={() => toggle(a.id)} className="mt-0.5" />
            <span className="leading-snug">{a.name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}