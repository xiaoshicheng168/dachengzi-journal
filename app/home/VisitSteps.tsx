"use client";

import { useState } from "react";
import { visit } from "../content/study";

export default function VisitSteps() {
  const [step, select] = useState(0);
  return (
    <div className="notepad">
      <div className="case"><span>拜访片段 · 示例</span><p>{visit.quote}</p></div>
      <div className="steps" role="group" aria-label="查看复盘示例">
        {visit.steps.map(([label],i) => <button key={label} aria-pressed={step===i} onClick={() => select(i)}>0{i+1}　{label}</button>)}
      </div>
      <div className="response" aria-live="polite"><h3>{visit.steps[step][1]}</h3><p>{visit.steps[step][2]}</p></div>
    </div>
  );
}
