import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Bell, CheckCheck, AlertCircle, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const TYPE_TO_ROUTE = {
  coaching: "/coaching",
  Coaching: "/coaching",
  evaluation: "/evaluations",
  Evaluation: "/evaluations",
  UserProfile: "/users",
  user: "/users",
  CalibrationSession: "/calibration",
  calibration: "/calibration",
  RFCase: "/repeated-failure",
  rf: "/repeated-failure",
  RFAction: "/repeated-failure",
  Assessment: "/repeated-failure",
  assessment: "/repeated-failure",
  Exam: "/exams",
  exam: "/exams",
  ExamAttempt: "/exams",
  "sample_size": "/sample-size",
  "SampleSizeCalculation": "/sample-size",
  "randomization": "/sample-size",
  "RandomizationAssignment": "/program-randomization",
  "program_randomization": "/program-randomization",
};

export default function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [me, setMe] = useState(null);
  const ref = useRef(null);

  const load = async () => {
    try {
      const u = await base44.auth.me();
      setMe(u);
      const rows = await base44.entities.Notification.filter({ user_id: u.id }, "-created_date", 50);
      setItems(rows || []);
      setUnread((rows || []).filter((n) => !n.read).length);
    } catch (e) {}
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const markRead = async (n) => {
    if (!n.read) {
      await base44.entities.Notification.update(n.id, { read: true });
      load();
    }
  };

  const handleClick = async (n) => {
    await markRead(n);
    setOpen(false);
    const route = TYPE_TO_ROUTE[n.related_type] || TYPE_TO_ROUTE[n.type] || "/notifications";
    navigate(route);
  };

  const markAll = async () => {
    for (const n of items.filter((x) => !x.read)) {
      await base44.entities.Notification.update(n.id, { read: true });
    }
    load();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-lg hover:bg-slate-100 text-slate-600"
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 animate-pulse">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-slate-200 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <div className="font-semibold text-slate-800 text-sm">Notifications</div>
            {unread > 0 && (
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={markAll}>
                <CheckCheck size={14} className="mr-1" /> Mark all
              </Button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 && (
              <div className="text-center text-slate-400 py-8 text-sm">No notifications</div>
            )}
            {items.slice(0, 20).map((n) => (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className={`w-full text-left flex items-start gap-3 px-4 py-3 border-b border-slate-50 hover:bg-slate-50 transition-colors ${n.read ? "" : "bg-indigo-50/40"}`}
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${n.urgent ? "bg-rose-50 text-rose-600" : "bg-indigo-50 text-indigo-600"}`}>
                  {n.urgent ? <AlertCircle size={16} className="animate-pulse" /> : <Bell size={16} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`text-sm truncate ${n.read ? "text-slate-500 font-normal" : "text-slate-800 font-medium"}`}>{n.title}</div>
                  <div className="text-xs text-slate-500 line-clamp-2">{n.message}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{new Date(n.created_date).toLocaleString()}</div>
                </div>
                {!n.read && <div className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-2" />}
                <ChevronRight size={14} className="text-slate-300 shrink-0 mt-2" />
              </button>
            ))}
          </div>
          <button
            onClick={() => { setOpen(false); navigate("/notifications"); }}
            className="w-full text-center py-2.5 text-sm text-indigo-600 hover:bg-indigo-50 border-t border-slate-100 font-medium"
          >
            View all notifications
          </button>
        </div>
      )}
    </div>
  );
}