"use client";

import { useEffect, useState } from "react";
import { GUIDE_STEPS } from "@/lib/docs-data";

const KEY = "cluster-guide-checklist-v1";

export default function Checklist() {
  const [done, setDone] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setDone(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      /* storage unavailable — checklist still works in-memory */
    }
  }, []);

  const toggle = (id: string) =>
    setDone((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });

  const doneCount = GUIDE_STEPS.filter((s) => done[s.id]).length;

  return (
    <div>
      <p className="progress-line">
        Progress: <strong>{doneCount} / {GUIDE_STEPS.length}</strong> steps verified on real hardware
        <span className="progress-bar"><span style={{ width: `${(doneCount / GUIDE_STEPS.length) * 100}%` }} /></span>
      </p>
      {GUIDE_STEPS.map((step) => (
        <article key={step.id} className={`step-card ${done[step.id] ? "done" : ""}`}>
          <label className="step-head">
            <input type="checkbox" checked={Boolean(done[step.id])} onChange={() => toggle(step.id)} />
            <span>
              <strong>{step.title}</strong>
              <small>{step.goal}</small>
            </span>
          </label>
          <p><strong>Why:</strong> {step.why}</p>
          <ol>
            {step.actions.map((a) => <li key={a}>{a}</li>)}
          </ol>
          <p className="done-when"><strong>Done when:</strong> {step.doneWhen}</p>
        </article>
      ))}
    </div>
  );
}
