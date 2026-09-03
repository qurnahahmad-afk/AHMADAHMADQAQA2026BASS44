import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Bell, CheckCheck, AlertCircle, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePolledData } from "@/lib/dataLoading";

const TYPE_TO_ROUTE = {
  coaching: "/coaching", Coaching: "/coaching",
  evaluation: "/evaluations", Evaluation: "/evaluations",
  UserProfile: "/users", user: "/users",
  CalibrationSession: "/calibration", calibration: "/calibration",
  RFCase: "/repeated-failure", rf: "/repeated-failure",
  Exam: "/exams", exam: "/exams",
};

export default function Notifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);

  const load = async () => {
    try {
      const u = await base44.auth.me();
      const rows = await base44.entities.Notification.filter({ user_id: u.id }, "-created_date", 100);
      setItems(rows || []);
    } catch (e) {}
  };
  usePolledData(load);

  const markRead = async (n) => {
    if (!n.read) await base44.entities.Notification.update(n.id, { read: true });
    load();
  };
  const markAll = async () => {
    for (const n of items.filter((x) => !x.read)) await base44.entities.Notification.update(n.id, { read: true });
    load();
  };
  const openNotification = async (n) => {
    await markRead(n);
    const route = TYPE_TO_ROUTE[n.related_type] || TYPE_TO_ROUTE[n.type];
    if (route) navigate(route);
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500">System alerts and action items. Click to open the related page.</p>
        </div>
        <Button variant="outline" onClick={markAll}><CheckCheck size={16} className="mr-1" /> Mark all read</Button>
      </div>
      <div className="space-y-2">
        {items.map((n) => (
          <div
            key={n.id}
            className={`bg-white rounded-xl border p-4 shadow-sm flex items-start gap-3 cursor-pointer hover:shadow-md transition-shadow ${n.read ? "border-slate-200" : "border-indigo-300 bg-indigo-50/30"}`}
            onClick={() => openNotification(n)}
          >
            <div className={`w-9 h-9 rounded-full flex items-center justify-center ${n.urgent ? "bg-rose-50 text-rose-600" : "bg-indigo-50 text-indigo-600"}`}>
              {n.urgent ? <AlertCircle size={18} className="animate-pulse" /> : <Bell size={18} />}
            </div>
            <div className="flex-1">
              <div className="font-medium text-slate-800">{n.title}</div>
              <div className="text-sm text-slate-600">{n.message}</div>
              <div className="text-xs text-slate-400 mt-1">{new Date(n.created_date).toLocaleString()}</div>
            </div>
            <ChevronRight size={16} className="text-slate-300 mt-2" />
          </div>
        ))}
        {items.length === 0 && <div className="text-center text-slate-400 py-12">No notifications.</div>}
      </div>
    </div>
  );
}