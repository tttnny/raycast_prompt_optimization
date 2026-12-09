import { LocalStorage } from "@raycast/api";
import type { PromptTemplates } from "./prompts";

const storageKey = "enhancePromptTemplates";

export async function loadSavedPrompts(): Promise<PromptTemplates | undefined> {
  const stored = await LocalStorage.getItem<string>(storageKey);
  if (stored === undefined) return undefined;
  const prompts: Partial<PromptTemplates> | null = JSON.parse(stored);
  if (typeof prompts?.system !== "string" || typeof prompts.user !== "string") {
    throw new Error("Invalid saved prompts");
  }
  return { system: prompts.system, user: prompts.user };
}

export function savePrompts(prompts: PromptTemplates): Promise<void> {
  return LocalStorage.setItem(storageKey, JSON.stringify(prompts));
}
