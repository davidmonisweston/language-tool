"use client";

import { displayTerm } from "@/lib/display";
import React from "react";
import { matchesTerm } from "@/lib/types";

interface TermChipsProps {
  terms: string[];
  inputText?: string;
  confirmedTerms?: string[];
  label?: string;
}

export function TermChips({ terms, inputText = "", confirmedTerms, label }: TermChipsProps) {
  if (!terms.length) return null;

  return (
    <div style={{ background: "var(--panel-strong)", border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px" }}>
      {label ? (
        <p className="small muted" style={{ margin: "0 0 8px 0" }}>{label}</p>
      ) : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {terms.map((term) => {
          const confirmed = confirmedTerms?.includes(term);
          const typed = !confirmedTerms && matchesTerm(term, inputText);
          const active = confirmed || typed;
          return (
            <span
              key={term}
              style={{
                fontSize: "0.85rem",
                padding: "4px 11px",
                borderRadius: 12,
                border: `1px solid ${active ? "var(--success)" : "var(--border)"}`,
                background: active ? "var(--success-soft, #d1fae5)" : "var(--surface, #fff)",
                color: active ? "var(--success)" : "var(--ink-2)",
                fontWeight: active ? 600 : 400,
                transition: "all 0.3s ease",
              }}
            >
              {active ? "✓ " : ""}{displayTerm(term)}
            </span>
          );
        })}
      </div>
    </div>
  );
}
