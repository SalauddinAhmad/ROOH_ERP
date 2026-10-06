import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Card, IconTile, PageHeader, Pill } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { getSection, pageCount, sectionPerm, type SectionId } from "@/lib/modules";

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
        <div className="grid gap-5 lg:grid-cols-2">
          {s.menus.map((m) => (
            <Card key={m.name} title={m.name} action={<span className="text-xs text-muted-foreground">{m.pages.length} pages</span>}>
              <ul className="-mx-2 divide-y">
                {m.pages.map((p) => {
                  const inner = (
                    <>
                      <IconTile icon={s.icon} tone={p.built ? "brand" : "neutral"} />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                      {p.built ? <ChevronRight className="size-4 text-brand" /> : <Pill>Coming next</Pill>}
                    </>
                  );
                  return (
                    <li key={p.name}>
                      {p.built ? (
                        <Link to={p.built} className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-muted">{inner}</Link>
                      ) : (
                        <div className="flex min-h-14 items-center gap-3 px-2 py-2 opacity-80">{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </div>
      </div>
    </RequirePerm>
  );
}
