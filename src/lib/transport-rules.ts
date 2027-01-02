// School transport: record shapes and rules, shared by the server (transport.server.ts), the screens
// and the tests. No database or browser imports here.

export type RiderKind = "Employee" | "Student";

export interface RouteFields {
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
export interface TransportRoute extends RouteFields {
  id: string;
}
export interface Rider {
  id: string;
  routeId: string;
  kind: RiderKind;
  /** Student ID or Employee ID. */
  personId: string;
  name: string;
  checkpoint: string;
  since: string;
}
export interface TransportData {
  routes: TransportRoute[];
  riders: Rider[];
}
/** What the student record shows. */
export interface StudentRide {
  route: string;
  checkpoint: string;
  pickup: string;
  drop: string;
  since: string;
}

export const MAX_CHECKPOINTS = 30;
export const MAX_SEATS = 999;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Trimmed, without blanks or repeats, in the order given. */
export const cleanCheckpoints = (list: string[]) => [
  ...new Set(list.map((c) => c.trim()).filter(Boolean)),
];

export function routeProblem(r: RouteFields): string | null {
  if (!r.name.trim() || !r.start.trim() || !r.end.trim())
    return "Route name, start and end address are required";
  if (!TIME.test(r.pickup) || !TIME.test(r.drop)) return "Pick-up and drop-off time are required";
  if (!Number.isInteger(r.capacity) || r.capacity <= 0) return "Seat capacity must be more than 0";
  if (r.capacity > MAX_SEATS) return `Seat capacity cannot exceed ${MAX_SEATS}`;
  if (cleanCheckpoints(r.checkpoints).length > MAX_CHECKPOINTS)
    return `A route can have at most ${MAX_CHECKPOINTS} checkpoints`;
  return null;
}

/** A full route takes nobody else. */
export function seatProblem(riders: number, capacity: number): string | null {
  return riders >= capacity ? "This route is full" : null;
}

/** Capacity cannot drop below the people already on the route. */
export function capacityProblem(riders: number, capacity: number): string | null {
  return capacity < riders
    ? `${riders} people are on this route — capacity cannot be less than that`
    : null;
}
