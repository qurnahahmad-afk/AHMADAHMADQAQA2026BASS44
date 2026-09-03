import React from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

export default function KeywordChart({ keywords }) {
  if (!keywords || keywords.length === 0) {
    return <div className="text-center text-slate-400 py-12 text-sm">No keywords found in evaluation notes or feedback.</div>;
  }
  const data = keywords.slice(0, 15).map((k) => ({ word: k.word, count: k.count }));
  return (
    <ResponsiveContainer width="100%" height={380}>
      <BarChart data={data} layout="vertical" margin={{ top: 10, right: 20, bottom: 20, left: 90 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis type="number" tick={{ fontSize: 11, fill: "#4b5563" }} />
        <YAxis type="category" dataKey="word" width={90} tick={{ fontSize: 11, fill: "#4b5563" }} />
        <Tooltip contentStyle={{ fontSize: 12 }} />
        <Bar dataKey="count" name="Mentions" fill="#2A8B88" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}