import { createFileRoute } from "@tanstack/react-router";
import { CanteenWalletsPage } from "@/components/app/canteen-ui";
export const Route = createFileRoute("/staff/canteen/wallets")({
  head: () => ({
    meta: [
      { title: "ID Wallets — ROOH Canteen" },
      {
        name: "description",
        content: "ROOH school canteen id wallets, ID-linked payments and stock records.",
      },
      { property: "og:title", content: "ID Wallets — ROOH Canteen" },
      {
        property: "og:description",
        content: "School canteen operations at ROOH International School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CanteenWalletsPage,
});
