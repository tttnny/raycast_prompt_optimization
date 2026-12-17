import {
  Clipboard,
  closeMainWindow,
  environment,
  getPreferenceValues,
  openExtensionPreferences,
  PopToRootType,
  showHUD,
  showToast,
  Toast,
} from "@raycast/api";
import { CompletionError, rewriteText, type CompletionSettings } from "./completion";
import { openSelection } from "./selection";
import { loadSavedPrompts } from "./saved-prompts";

interface Settings extends CompletionSettings {
  outputMode: "replace" | "copy";
}

export default async function Rewrite() {
  // Reveal the editor before querying the focused element when invoked from search.
  await closeMainWindow({ popToRootType: PopToRootType.Suspended });
  const selection = await openSelection(environment.assetsPath);
  if (selection === "unavailable") {
    await showToast({
      style: Toast.Style.Failure,
      title: "无法检查选区",
      message: "请检查 Raycast 的辅助功能权限，并确认扩展已完整构建。",
    });
    return;
  }
  if (selection === "empty") {
    await showToast({
      style: Toast.Style.Failure,
      title: "未读取到选中的文字",
      message: "请先选中文字。部分应用不支持通过辅助功能读取选区。",
    });
    return;
  }

  let toast: Toast | undefined;
  try {
    toast = await showToast({
      style: Toast.Style.Animated,
      title: "正在优化编程提示词…",
    });
    const settings = getPreferenceValues<Settings>();
    const prompts = await loadSavedPrompts().catch(() => {
      throw new CompletionError("无法读取已保存的提示词，请稍后重试。");
    });
    const output = await rewriteText(selection.text, { ...settings, prompts });

    await Clipboard.copy(output);
    const status = settings.outputMode === "copy" ? "copied" : await selection.replace(output);
    await toast.hide();
    const messages = {
      copied: "已复制优化结果",
      replaced: "已替换选区并复制优化结果",
      changed: "窗口或选区已变化，优化结果已复制",
      unsupported: "无法安全替换，已复制优化结果（可按 ⌘V 粘贴）",
      failed: "未能确认替换，优化结果已复制",
    };
    await showHUD(messages[status], { popToRootType: PopToRootType.Immediate });
  } catch (error) {
    if (!toast) throw error;
    toast.style = Toast.Style.Failure;
    toast.title = "优化失败";
    toast.message = error instanceof CompletionError ? error.message : "无法处理结果，请稍后再试。";
    toast.primaryAction = { title: "打开扩展设置", onAction: openExtensionPreferences };
  } finally {
    selection.close();
  }
}
