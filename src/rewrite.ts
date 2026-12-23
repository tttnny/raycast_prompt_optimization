import {
  Clipboard,
  closeMainWindow,
  environment,
  openExtensionPreferences,
  PopToRootType,
  showHUD,
  showToast,
  Toast,
} from "@raycast/api";
import { CompletionError } from "./completion";
import { openSelection } from "./selection";
import { optimize, reportResult } from "./optimization";
import { editResult } from "./composer";

export default function Rewrite() {
  return runRewrite(false);
}

export async function runRewrite(edit: boolean) {
  // Reveal the editor before querying the focused element when invoked from search.
  await closeMainWindow({ popToRootType: PopToRootType.Suspended });
  const selection = await openSelection(environment.assetsPath, edit);
  if (selection === "unavailable") {
    await showToast({
      style: Toast.Style.Failure,
      title: "无法检查选区",
      message: "请检查 Raycast 的辅助功能权限，并确认扩展已完整构建。",
    });
    return;
  }
  if (selection === "empty" && !edit) {
    await showToast({
      style: Toast.Style.Failure,
      title: "未读取到选中的文字",
      message: "请先选中文字。部分应用不支持通过辅助功能读取选区。",
    });
    return;
  }

  let toast: Toast | undefined;
  try {
    if (edit) {
      const text = selection === "empty" ? await editResult() : await editResult(selection.text);
      if (!text) return;
      await Clipboard.copy(text);
      if (selection === "empty") {
        await showHUD("已复制内容", { popToRootType: PopToRootType.Immediate });
      } else {
        await reportResult(await selection.replace(text));
      }
      return;
    }
    if (selection === "empty") return;
    toast = await showToast({
      style: Toast.Style.Animated,
      title: "正在优化编程提示词…",
    });
    const { output, outputMode } = await optimize(selection.text);
    await Clipboard.copy(output);
    const status = outputMode === "copy" ? "copied" : await selection.replace(output);
    await toast.hide();
    await reportResult(status);
  } catch (error) {
    if (!toast) toast = await showToast({ title: "优化失败", style: Toast.Style.Failure });
    toast.style = Toast.Style.Failure;
    toast.title = "优化失败";
    toast.message = error instanceof CompletionError ? error.message : "无法处理结果，请稍后再试。";
    toast.primaryAction = { title: "打开扩展设置", onAction: openExtensionPreferences };
  } finally {
    if (selection !== "empty") selection.close();
  }
}
