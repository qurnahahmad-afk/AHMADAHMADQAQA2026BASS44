import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useProfile } from "@/lib/UserProfileContext";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import Calculator from "@/components/sample-size/Calculator";
import HistoryTable from "@/components/sample-size/HistoryTable";
import RandomizationPanel from "@/components/sample-size/RandomizationPanel";
import MonitoringChart from "@/components/sample-size/MonitoringChart";
import { Calculator as CalcIcon, Shuffle, BarChart3, History } from "lucide-react";
import { resilientAll, usePolledData } from "@/lib/dataLoading";

export default function SampleSize() {
  const { profile } = useProfile();
  const [tab, setTab] = useState("calculator");
  const [projects, setProjects] = useState([]);
  const [lobs, setLobs] = useState([]);
  const [users, setUsers] = useState([]);
  const [calcs, setCalcs] = useState([]);
  const [transactions, setTransactions] = useState([]);

  const load = async () => {
    const [p, l, u, c, t] = await resilientAll([
      base44.entities.Project.filter({ status: "active" }),
      base44.entities.LOB.filter({ status: "active" }),
      base44.entities.UserProfile.filter({ status: "active" }),
      base44.entities.SampleSizeCalculation.list("-created_date", 200),
      base44.entities.RandomizationTransaction.list("-created_date", 500),
    ]);
    setProjects(p || []);
    setLobs(l || []);
    setUsers(u || []);
    setCalcs(c || []);
    setTransactions(t || []);
  };

  usePolledData(load);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Sample Size Calculation</h1>
        <p className="text-sm text-slate-500">Calculate sample sizes per Project/LOB, randomize transactions, and assign to evaluators</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="calculator"><CalcIcon size={14} className="mr-1" /> Calculator</TabsTrigger>
          <TabsTrigger value="history"><History size={14} className="mr-1" /> History</TabsTrigger>
          <TabsTrigger value="randomization"><Shuffle size={14} className="mr-1" /> Randomization</TabsTrigger>
          <TabsTrigger value="monitoring"><BarChart3 size={14} className="mr-1" /> Monitoring</TabsTrigger>
        </TabsList>

        <TabsContent value="calculator" className="space-y-4">
          <Calculator projects={projects} lobs={lobs} onSaved={load} />
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <HistoryTable records={calcs} />
        </TabsContent>

        <TabsContent value="randomization" className="space-y-4">
          <RandomizationPanel projects={projects} lobs={lobs} users={users} profile={profile} />
        </TabsContent>

        <TabsContent value="monitoring" className="space-y-4">
          <MonitoringChart transactions={transactions} sampleSizeCalcs={calcs} />
        </TabsContent>
      </Tabs>
    </div>
  );
}