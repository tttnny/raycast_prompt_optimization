import { LocalStorage } from "@raycast/api";
import type { FullPrompts } from "./prompts";

const storageKey = "fullPrompts";

export async function loadSavedPrompts(): Promise<FullPrompts | undefined> {
  const stored = await LocalStorage.getItem<string>(storageKey);
  if (stored === undefined) return undefined;
  const prompts: Partial<FullPrompts> | null = JSON.parse(stored);
  if (typeof prompts?.tidy !== "string" || typeof prompts.optimize !== "string") {
    throw new Error("Invalid saved prompts");
  }
  return { tidy: prompts.tidy, optimize: prompts.optimize };
}

export function savePrompts(prompts: FullPrompts): Promise<void> {
  return LocalStorage.setItem(storageKey, JSON.stringify(prompts));
}
