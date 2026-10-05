import { Link } from "@tanstack/react-router";

export function Card({ title, link, className = "", children }: { title: string; link?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`rounded-3xl border bg-card p-5 shadow-soft ${className}`}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-primary">{title}</h2>
        {link && <Link to={link} className="text-xs font-semibold text-brand">View all</Link>}
      </div>
      {children}
    </section>
  );
}
