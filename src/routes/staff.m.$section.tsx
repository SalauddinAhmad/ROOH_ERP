import { createFileRoute, notFound } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { getSection, sectionPerm, type SectionId } from "@/lib/modules";
import { TaskNavigator } from "@/components/app/TaskNavigator";

export const Route = createFileRoute("/staff/m/$section")({
  loader: ({ params }) => {
    const s = getSection(params.section);
    if (!s) throw notFound();
    return { id: s.id };
  },
  head: ({ loaderData }) => {
    const section = loaderData ? getSection(loaderData.id) : undefined;
    const title = `${section?.label ?? "Section unavailable"} — ROOH ERP`;
    const description = section?.summary ?? "The requested ROOH ERP section is unavailable.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { name: "robots", content: "noindex" },
      ],
    };
  },
  notFoundComponent: SectionMissing,
  component: SectionPage,
});

function SectionMissing() {
  return (
    <p className="mt-10 text-center text-sm text-muted-foreground">This section does not exist.</p>
  );
}

function SectionPage() {
  const { id } = Route.useLoaderData();
  const s = getSection(id);
  if (!s) return <SectionMissing />;

  return (
    <RequirePerm perm={sectionPerm(s.id as SectionId)}>
      <div className="space-y-5">
        <PageHeader title={s.label} subtitle={s.summary} />
        <div className="h-[min(46rem,75vh)] min-h-96 max-w-xl">
          <TaskNavigator key={s.id} section={s} embedded onNavigate={() => {}} />
        </div>
      </div>
    </RequirePerm>
  );
}
