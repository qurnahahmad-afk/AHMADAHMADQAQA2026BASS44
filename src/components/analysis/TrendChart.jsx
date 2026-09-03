import React from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";

export default function TrendChart({ data }) {
  if (!data || data.length === 0) {
    return <div className="text-center text-slate-400 py-12 text-sm">No trend data available for the selected range.</div>;
  }
  return (
    <ResponsiveContainer width="100%" height={380}>
      <LineChart data={data} margin={{ top: 20, right: 20, bottom: 20, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#4b5563" }} />
        <YAxis tick={{ fontSize: 11, fill: "#4b5563" }} />
        <Tooltip contentStyle={{ fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="errors" name="Errors" stroke="#2A8B88" strokeWidth={2} dot={{ r: 3 }} />
        <Line type="monotone" dataKey="evals" name="Evaluations" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}