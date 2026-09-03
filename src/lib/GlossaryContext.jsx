import React, { createContext, useContext, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

const DEFAULT_TERMS = {
  PROJECT: "Project",
  EVALUATION: "Evaluation",
  COACHING: "Coaching",
  AGENT: "Agent",
  LOB: "LOB",
  CALIBRATION: "Calibration",
  RF: "Repeated Failure",
  EXAM: "Monthly Exam",
};

const GlossaryContext = createContext({ term: (k) => k });

export function GlossaryProvider({ children }) {
  const [terms, setTerms] = useState(DEFAULT_TERMS);

  useEffect(() => {
    let active = true;
    base44.entities.Glossary.list()
      .then((rows) => {
        if (!active) return;
        const map = { ...DEFAULT_TERMS };
        (rows || []).forEach((g) => {
          if (g.active !== false && g.display_name) map[g.system_key] = g.display_name;
        });
        setTerms(map);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const term = (key) => terms[key] || DEFAULT_TERMS[key] || key;
  return <GlossaryContext.Provider value={{ term, terms }}>{children}</GlossaryContext.Provider>;
}

export function useGlossary() {
  return useContext(GlossaryContext);
}