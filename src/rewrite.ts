import {
  Clipboard,
  closeMainWindow,
  getFrontmostApplication,
  getPreferenceValues,
  getSelectedText,
  openExtensionPreferences,
  PopToRootType,
  showHUD,
  showToast,
  Toast,
} from "@raycast/api";
import { CompletionError, rewriteText, type CompletionSettings } from "./completion";
import { readSelectionWithRetry, replaceSelectionSafely, type SelectionEnvironment } from "./replace-selection";
import { loadSavedPrompts } from "./saved-prompts";

interface Settings extends CompletionSettings {
  outputMode: "replace" | "copy";
}

const selectionEnv: SelectionEnvironment = {
  getFrontmostApplication: async () => {
    const app = await getFrontmostApplication();
    return { path: app.path, bundleId: app.bundleId };
  },
  getSelectedText,
  closeMainWindow: () => closeMainWindow({ popToRootType: PopToRootType.Suspended }),
  copyToClipboard: (text) => Clipboard.copy(text),
  pasteText: (text) => Clipboard.paste(text, { closeMainWindow: false }),
  readClipboardText: () => Clipboard.readText(),
};

export default async function Rewrite() {
  const selection = await readSelectionWithRetry(selectionEnv);
  if (!selection) {
    await showToast({
      style: Toast.Style.Failure,
      title: "未读取到选中的文字",
      message: "请在原应用中选中文字，再运行「优化选中文字」。",
    });
    return;
  }

  const toast = await showToast({
    style: Toast.Style.Animated,
    title: "正在优化编程提示词…",
  });

  try {
    const settings = getPreferenceValues<Settings>();
    const prompts = await loadSavedPrompts().catch(() => {
      throw new CompletionError("无法读取已保存的提示词，请稍后重试。");
    });
    const output = await rewriteText(selection.text, { ...settings, prompts });

    if (settings.outputMode === "copy") {
      await Clipboard.copy(output);
      await toast.hide();
      await showHUD("已复制优化结果", { popToRootType: PopToRootType.Immediate });
      return;
    }

    const result = await replaceSelectionSafely(selectionEnv, selection, output);
    await toast.hide();

    if (result.status === "copied_app_changed") {
      await showHUD("已切换应用，优化结果已复制到剪贴板", {
        popToRootType: PopToRootType.Immediate,
      });
      return;
    }
    if (result.status === "copied_paste_failed") {
      await showHUD("无法自动粘贴，已复制优化结果（可按 ⌘V 粘贴）", {
        popToRootType: PopToRootType.Immediate,
      });
      return;
    }

    await showHUD("已粘贴并复制优化结果", { popToRootType: PopToRootType.Immediate });
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "优化失败";
    toast.message = error instanceof CompletionError ? error.message : "无法处理结果，请稍后再试。";
    toast.primaryAction = { title: "打开扩展设置", onAction: openExtensionPreferences };
  }
}
