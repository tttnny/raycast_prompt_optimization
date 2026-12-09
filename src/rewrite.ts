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
import { loadSavedPrompts } from "./saved-prompts";

interface Settings extends CompletionSettings {
  outputMode: "replace" | "copy";
}

interface Selection {
  text: string;
  applicationPath: string;
}

async function readSelection(): Promise<Selection | null> {
  try {
    const application = await getFrontmostApplication();
    const text = await getSelectedText();
    return text.trim() ? { text, applicationPath: application.path } : null;
  } catch {
    return null;
  }
}

export default async function Rewrite() {
  const selection = await readSelection();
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

    await closeMainWindow({ popToRootType: PopToRootType.Suspended });
    const current = await readSelection();
    if (current?.applicationPath !== selection.applicationPath || current.text !== selection.text) {
      await Clipboard.copy(output);
      await toast.hide();
      await showHUD("原选区已变化或无法读取，已复制优化结果", {
        popToRootType: PopToRootType.Immediate,
      });
      return;
    }

    await Clipboard.copy(output);
    try {
      await Clipboard.paste(output, { closeMainWindow: false });
    } finally {
      if ((await Clipboard.readText()) !== output) {
        await Clipboard.copy(output);
      }
    }
    await toast.hide();
    await showHUD("已粘贴并复制优化结果", { popToRootType: PopToRootType.Immediate });
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "优化失败";
    toast.message = error instanceof CompletionError ? error.message : "无法处理结果，请稍后再试。";
    toast.primaryAction = { title: "打开扩展设置", onAction: openExtensionPreferences };
  }
}
