import { getPreferenceValues, PopToRootType, showHUD } from "@raycast/api";
import { CompletionError, rewriteText, type CompletionSettings } from "./completion";
import { loadSavedPrompts } from "./saved-prompts";
import type { PasteStatus } from "./selection";

interface Settings extends CompletionSettings {
  outputMode: "replace" | "copy";
}

export async function optimize(text: string, signal?: AbortSignal) {
  const settings = getPreferenceValues<Settings>();
  const prompts = await loadSavedPrompts().catch(() => {
    throw new CompletionError("无法读取已保存的提示词，请稍后重试。");
  });
  const output = await rewriteText(text, { ...settings, prompts }, signal);
  return { output, outputMode: settings.outputMode };
}

export async function reportResult(status: PasteStatus | "copied") {
  const messages = {
    copied: "已复制优化结果",
    replaced: "已替换选区并复制优化结果",
    changed: "窗口或选区已变化，优化结果已复制",
    unsupported: "无法安全替换，已复制优化结果（可按 ⌘V 粘贴）",
    failed: "未能确认替换，优化结果已复制",
  };
  await showHUD(messages[status], { popToRootType: PopToRootType.Immediate });
}
