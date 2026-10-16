import { createFileRoute } from "@tanstack/react-router";
import { AccountsPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/accounts")({
  head: () => ({ meta: [{ title: "Transaction Accounts — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <AccountsPage />,
});
