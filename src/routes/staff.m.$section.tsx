import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowUpRight, Search } from "lucide-react";
import { PageHeader, Pill } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { getSection, pageCount, sectionPerm, type SectionId } from "@/lib/modules";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/staff/m/$section")({
  loader: ({ params }) => {
    const s = getSection(params.section);
    if (!s) throw notFound();
    return { id: s.id };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData ? getSection(loaderData.id)?.label : "Section"} — ROOH ERP` }, { name: "robots", content: "noindex" }],
  }),
  notFoundComponent: SectionMissing,
  component: SectionPage,
});

function SectionMissing() {
  return <p className="mt-10 text-center text-sm text-muted-foreground">This section does not exist.</p>;
}

function SectionPage() {
  const { id } = Route.useLoaderData();
  const s = getSection(id)!;
  const built = s.menus.flatMap((m) => m.pages).filter((p) => p.built).length;

  return (
    <RequirePerm perm={sectionPerm(s.id as SectionId)}>
      <div className="space-y-5">
        <PageHeader title={s.label} subtitle={s.summary} action={<Pill tone="info">{built}/{pageCount(s)} pages ready</Pill>} />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,.6fr)]">
          <section className="overflow-hidden rounded-3xl bg-hero p-6 text-primary-foreground shadow-soft sm:p-8">
            <p className="text-xs font-semibold uppercase text-primary-foreground/65">Section workspace</p>
            <h2 className="mt-2 max-w-xl text-2xl font-bold">Choose {s.label} from the sidebar whenever you need another task.</h2>
            <p className="mt-2 max-w-2xl text-sm text-primary-foreground/70">The Task Navigator keeps page search, groups and favorites close without turning this workspace into a long directory.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {s.menus.slice(0, 4).map((menu) => <span key={menu.name} className="rounded-full bg-primary-foreground/10 px-3 py-1.5 text-xs font-semibold">{menu.name}</span>)}
            </div>
          </section>
          <section className="rounded-3xl border bg-card p-6 shadow-soft">
            <span className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand"><Search className="size-5" /></span>
            <h2 className="mt-4 font-bold text-primary">Fast task access</h2>
            <p className="mt-1 text-sm text-muted-foreground">Search all {pageCount(s)} pages or keep frequent work in Favorites.</p>
            <Button className="mt-5 w-full bg-brand text-brand-foreground hover:bg-brand/90" onClick={() => document.querySelector<HTMLButtonElement>(`button[aria-label=\"Open ${s.label} tasks\"]`)?.click()}>
              Open Task Navigator <ArrowUpRight />
            </Button>
          </section>
        </div>
      </div>
    </RequirePerm>
  );
}
