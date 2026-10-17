import { RequirePerm } from "@/components/app/RequirePerm";
import { createFileRoute } from "@tanstack/react-router";
import { AccountsPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/daily")({
  head: () => ({ meta: [{ title: "Daily Transaction Report — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <RequirePerm perm="finance.reports"><AccountsPage daily /></RequirePerm>,
});
