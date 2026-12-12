import type React from "react";
export function Stat({
  title,
  value,
  icon,
  foot,
  accent = false,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  foot: string;
  accent?: boolean;
}) {
  return (
    <article className={"stat " + (accent ? "accent" : "")}>
      <div>
        <span>{title}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <small>{foot}</small>
    </article>
  );
}
