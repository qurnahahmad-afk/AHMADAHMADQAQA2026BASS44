import React from "react";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export default function DashboardFilters({ filters, setFilters, projects, lobs, taskTypes, coaches, onClear }) {
  const upd = (k, v) => setFilters({ ...filters, [k]: v });
  const filteredLobs = filters.project_id ? lobs.filter((l) => l.project_id === filters.project_id) : lobs;
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
        <div className="space-y-1">
          <Label className="text-xs text-slate-500">Project</Label>
          <Select value={filters.project_id || "all"} onValueChange={(v) => upd("project_id", v === "all" ? "" : v)}>
            <SelectTrigger className="h-9"><SelectValue placeholder="All Projects" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Projects</SelectItem>
              {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-slate-500">LOB</Label>
          <Select value={filters.lob_id || "all"} onValueChange={(v) => upd("lob_id", v === "all" ? "" : v)}>
            <SelectTrigger className="h-9"><SelectValue placeholder="All LOBs" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All LOBs</SelectItem>
              {filteredLobs.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-slate-500">Task Type</Label>
          <Select value={filters.task_type || "all"} onValueChange={(v) => upd("task_type", v === "all" ? "" : v)}>
            <SelectTrigger className="h-9"><SelectValue placeholder="All" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              {taskTypes.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-slate-500">Coach</Label>
          <Select value={filters.coach || "all"} onValueChange={(v) => upd("coach", v === "all" ? "" : v)}>
            <SelectTrigger className="h-9"><SelectValue placeholder="All Coaches" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Coaches</SelectItem>
              {coaches.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-slate-500">Date Filter</Label>
          <Select value={filters.date_filter} onValueChange={(v) => upd("date_filter", v)}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Time</SelectItem>
              <SelectItem value="day">Day</SelectItem>
              <SelectItem value="week">Week</SelectItem>
              <SelectItem value="month">Month</SelectItem>
              <SelectItem value="quarter">Quarter</SelectItem>
              <SelectItem value="year">Year</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-slate-500">Date Value</Label>
          <Input type="date" value={filters.date_value} onChange={(e) => upd("date_value", e.target.value)} className="h-9" disabled={filters.date_filter === "all"} />
        </div>
      </div>
      <div className="mt-2">
        <button onClick={onClear} className="text-xs text-teal-700 hover:underline">Clear Filters</button>
      </div>
    </div>
  );
}