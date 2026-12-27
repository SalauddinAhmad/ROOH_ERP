import { RequirePerm } from "@/components/app/RequirePerm";
import { createFileRoute } from "@tanstack/react-router";
import { AccountsPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/accounts")({
  head: () => ({
    meta: [
      { title: "Transaction Accounts — ROOH ERP" },
      {
        name: "description",
        content: "Transaction Accounts in the ROOH International School workspace.",
      },
      { property: "og:title", content: "Transaction Accounts — ROOH ERP" },
      {
        property: "og:description",
        content: "Transaction Accounts in the ROOH International School workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequirePerm perm="finance.close">
      <AccountsPage />
    </RequirePerm>
  ),
});
