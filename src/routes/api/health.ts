import { createFileRoute } from "@tanstack/react-router";

// Uptime check for the VPS (no private data returned).
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const { dbConfigured, pingDb } = await import("@/lib/db/client.server");
        const db = dbConfigured() ? await pingDb() : { ok: false };
        return Response.json(
          { app: "ok", database: dbConfigured() ? (db.ok ? "ok" : "down") : "not-configured" },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
