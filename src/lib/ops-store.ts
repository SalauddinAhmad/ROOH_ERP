// Transport routes and their riders, still saved in this browser. Everything else of Store &
// Operations is on the school server; the lists saved here earlier are kept, not read for new work.
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import { createIdMaker, repairIds } from "./record-ids";
import type { Deal, OpsAuditRow, Party, Product, Supplier } from "./ops-rules";
import { today } from "./dates";

export interface Route {
  id: string;
  name: string;
  description: string;
  start: string;
  end: string;
  pickup: string;
  drop: string;
  supervisorId: string;
  checkpoints: string[];
  capacity: number;
}
export interface RouteMember {
  routeId: string;
  kind: "Employee" | "Student";
  personId: string;
  checkpoint: string;
  since: string;
}

interface State extends WithArchive {
  customers: Party[];
  vendors: Party[];
  products: Product[];
  deals: Deal[];
  // Procurement papers saved here before they moved to the server are kept as they are.
  requisitions: unknown[];
  suppliers: Supplier[];
  cs: unknown[];
  pos: unknown[];
  frs: unknown[];
  audit: OpsAuditRow[];
  routes: Route[];
  members: RouteMember[];
  seq: number;
}

function seed(): State {
  return {
    seq: 100,
    customers: [],
    vendors: [],
    products: [],
    deals: [],
    requisitions: [],
    suppliers: [],
    cs: [],
    pos: [],
    frs: [],
    audit: [],
    routes: [],
    members: [],
  };
}

const store = createBrowserStore<State>({
  key: "rooh-ops-store-v1",
  seed,
  migrate: (saved) =>
    repairIds(saved, ["customers", "vendors", "products", "suppliers", "deals", "routes"]),
});
export const useOps = store.use;
export const getOps = store.get;
const nextId = createIdMaker(store);
type R = { ok: true; id?: string } | { ok: false; error: string };
const fail = (error: string): R => ({ ok: false, error });
const log = (byId: string, action: string, ref: string) =>
  store.set((s) => ({
    ...s,
    audit: [{ at: new Date().toISOString(), byId, action, ref }, ...s.audit].slice(0, 1000),
  }));

export const ops = {
  // ----- transport -----
  saveRoute(r: Omit<Route, "id"> & { id?: string }, byId: string): R {
    if (!r.name.trim() || !r.start.trim() || !r.end.trim())
      return fail("Route name, start and end address are required");
    if (!r.pickup || !r.drop) return fail("Pick-up and drop-off time are required");
    if (!(r.capacity > 0)) return fail("Seat capacity must be more than 0");
    if (
      store
        .get()
        .routes.some((x) => x.id !== r.id && x.name.toLowerCase() === r.name.trim().toLowerCase())
    )
      return fail("A route with this name exists");
    const id = r.id ?? nextId("RT");
    store.set((s) => ({
      ...s,
      routes: s.routes.some((x) => x.id === id)
        ? s.routes.map((x) => (x.id === id ? { ...r, id } : x))
        : [...s.routes, { ...r, id }],
    }));
    log(byId, "Route saved", id);
    return { ok: true };
  },
  /** A route with assigned riders cannot be deleted. */
  removeRoute(id: string, byId: string): R {
    const s = store.get();
    if (!s.routes.some((x) => x.id === id)) return fail("Route not found");
    if (s.members.some((m) => m.routeId === id))
      return fail("People are assigned to this route — remove them first");
    store.set((x) => archiveRow(x, "routes", id));
    log(byId, "Route deleted", id);
    return { ok: true };
  },
  assign(m: Omit<RouteMember, "since">, byId: string): R {
    const s = store.get(),
      route = s.routes.find((r) => r.id === m.routeId);
    if (!route) return fail("Choose a route");
    if (s.members.some((x) => x.personId === m.personId))
      return fail("Already on a route — remove them first");
    if (s.members.filter((x) => x.routeId === m.routeId).length >= route.capacity)
      return fail("This route is full");
    store.set((x) => ({ ...x, members: [...x.members, { ...m, since: today() }] }));
    log(byId, `${m.kind} ${m.personId} assigned`, m.routeId);
    return { ok: true };
  },
  unassign(personId: string, byId: string) {
    store.set((s) => ({ ...s, members: s.members.filter((m) => m.personId !== personId) }));
    log(byId, `${personId} removed from route`, "transport");
  },
};
