import type { Profile } from "../types";
import { parseCode, validItems, validProfile } from "./profileSchema";

export const maxMembers = 32;
export const accountCodeLength = 24;

export function isAccountCode(value: unknown): value is string {
  return typeof value === "string" && /^A-[A-Za-z0-9]+$/.test(value) && value.length === accountCodeLength + 2;
}

export function validMembers(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= maxMembers &&
    value.every((id) => typeof id === "string" && parseCode("global", "G-" + id) === id) &&
    new Set(value).size === value.length;
}

export type AccountAction =
  | { action: "create"; code: string; members: string[] }
  | { action: "open" | "dissolve"; code: string }
  | { action: "add" | "remove"; code: string; member: string };

export interface Sharing {
  linked: boolean;
  purchased: string[];
}

export function validSharing(value: unknown): value is Sharing {
  const view = value as Partial<Sharing> | null;
  return typeof view?.linked === "boolean" && validItems("global", view.purchased) &&
    (view.linked || view.purchased.length === 0);
}

export function validAccountProfiles(value: unknown): value is Profile[] {
  return Array.isArray(value) && value.every((p) => validProfile("global", p)) &&
    validMembers(value.map((p) => p.id));
}
