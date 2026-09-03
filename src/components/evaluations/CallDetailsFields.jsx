import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const MONITORING_TYPES = ["Daily", "Program", "User", "Client"];

export default function CallDetailsFields({ metadata, setMetadata }) {
  const set = (key, value) => setMetadata((m) => ({ ...m, [key]: value }));
  return (
    <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
      <h4 className="font-semibold text-slate-800 mb-2">
        Call Details <span className="text-xs text-rose-500 font-normal">*</span>
      </h4>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <Label className="text-xs text-slate-500">Transaction Date <span className="text-rose-500">*</span></Label>
          <Input type="date" value={metadata.transaction_date || metadata.email_date || ""} onChange={(e) => set("transaction_date", e.target.value)} className="mt-1" />
        </div>
        <div>
          <Label className="text-xs text-slate-500">Call Duration (HH:MM:SS) <span className="text-rose-500">*</span></Label>
          <Input value={metadata.call_duration || ""} onChange={(e) => set("call_duration", e.target.value)} placeholder="00:00:00" className="mt-1" />
        </div>
        <div>
          <Label className="text-xs text-slate-500">Monitoring Type <span className="text-rose-500">*</span></Label>
          <Select value={metadata.monitoring_type || ""} onValueChange={(v) => set("monitoring_type", v)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Select type..." /></SelectTrigger>
            <SelectContent>
              {MONITORING_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}