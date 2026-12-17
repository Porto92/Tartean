import type { ReactNode } from "react";

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="empty">
      <h2 className="title-md empty-title">{title}</h2>
      <p className="body-lg empty-text">{children}</p>
    </section>
  );
}
