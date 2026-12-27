import { createFileRoute } from "@tanstack/react-router";

// Uptime check for the VPS (no private data returned). 503 when the database should be there but is not.
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const { dbConfigured, pingDb } = await import("@/lib/db/client.server");
        const database = !dbConfigured() ? "not-configured" : (await pingDb()).ok ? "ok" : "down";
        return Response.json(
          { app: "ok", database },
          {
            status: database === "down" ? 503 : 200,
            headers: { "cache-control": "no-store" },
          },
        );
      },
    },
  },
});
