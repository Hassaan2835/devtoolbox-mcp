import { randomUUID } from "node:crypto";

/** Generate `count` random version-4 UUIDs. */
export function generateUuids(count: number): string[] {
  return Array.from({ length: count }, () => randomUUID());
}
