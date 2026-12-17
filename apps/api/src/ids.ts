import { nanoid } from "nanoid";

export function id(prefix?: string): string {
  return prefix ? `${prefix}_${nanoid(12)}` : nanoid(16);
}

export function shareSlug(): string {
  return nanoid(10);
}
