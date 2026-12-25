import { RequirePerm } from "@/components/app/RequirePerm";
import { createFileRoute } from "@tanstack/react-router";
import { AccountsPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/daily")({
  head: () => ({
    meta: [
      { title: "Daily Transaction Report — ROOH ERP" },
      {
        name: "description",
        content: "Daily Transaction Report in the ROOH International School workspace.",
      },
      { property: "og:title", content: "Daily Transaction Report — ROOH ERP" },
      {
        property: "og:description",
        content: "Daily Transaction Report in the ROOH International School workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequirePerm perm="finance.reports">
      <AccountsPage daily />
    </RequirePerm>
  ),
});
