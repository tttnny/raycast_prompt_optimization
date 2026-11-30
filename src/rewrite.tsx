import {
  Action,
  ActionPanel,
  Clipboard,
  closeMainWindow,
  getFrontmostApplication,
  getPreferenceValues,
  getSelectedText,
  Icon,
  List,
  openExtensionPreferences,
  PopToRootType,
  showHUD,
  showToast,
  Toast,
} from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { CompletionError, rewriteText, type CompletionSettings } from "./completion";
import PromptSettings from "./prompt-settings";
import type { RewriteMode } from "./prompts";
import { loadSavedPrompts } from "./saved-prompts";

interface Settings extends CompletionSettings {
  outputMode: "replace" | "copy";
  optimizeReasoningEffort?: CompletionSettings["reasoningEffort"];
}

interface Selection {
  text: string;
  applicationPath: string;
}

const modes: { id: RewriteMode; title: string; subtitle: string }[] = [
  { id: "tidy", title: "结构化整理", subtitle: "整理口述，保留原意和细节" },
  { id: "optimize", title: "编程提示词优化", subtitle: "补充上下文和约束，让编程请求更明确" },
];

async function readSelection(): Promise<Selection | null> {
  try {
    const application = await getFrontmostApplication();
    const text = await getSelectedText();
    return text.trim() ? { text, applicationPath: application.path } : null;
  } catch {
    return null;
  }
}

export default function Rewrite() {
  const [selection, setSelection] = useState<Selection | null | undefined>(undefined);
  const [pendingMode, setPendingMode] = useState<RewriteMode>();
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    void readSelection().then((result) => {
      if (active) setSelection(result);
    });
    return () => {
      active = false;
      request.current?.abort();
    };
  }, []);

  async function run(mode: RewriteMode) {
    if (!selection || request.current) return;

    const controller = new AbortController();
    request.current = controller;
    setPendingMode(mode);
    try {
      const settings = getPreferenceValues<Settings>();
      const fullPrompts = await loadSavedPrompts().catch(() => {
        throw new CompletionError("无法读取已保存的提示词，请稍后重试。");
      });
      if (controller.signal.aborted) return;
      const output = await rewriteText(selection.text, mode, { ...settings, reasoningEffort: mode === "optimize" ? settings.optimizeReasoningEffort : settings.reasoningEffort, fullPrompts }, controller.signal);
      if (controller.signal.aborted) return;
      if (settings.outputMode === "copy") {
        await Clipboard.copy(output);
        await showHUD("已复制优化结果", { popToRootType: PopToRootType.Immediate });
        return;
      }
      await closeMainWindow({ popToRootType: PopToRootType.Suspended });
      const current = await readSelection();
      if (controller.signal.aborted) return;
      if (current?.applicationPath !== selection.applicationPath || current.text !== selection.text) {
        await Clipboard.copy(output);
        await showHUD("原选区已变化或无法读取，已复制优化结果", {
          popToRootType: PopToRootType.Immediate,
        });
        return;
      }
      await Clipboard.copy(selection.text);
      if (controller.signal.aborted) return;
      try {
        await Clipboard.paste(output, { closeMainWindow: false });
      } finally {
        if ((await Clipboard.readText()) !== selection.text) {
          await Clipboard.copy(selection.text);
        }
      }
      await showHUD("已粘贴优化结果，原文已复制", { popToRootType: PopToRootType.Immediate });
    } catch (error) {
      if (controller.signal.aborted) return;
      await showToast({
        style: Toast.Style.Failure,
        title: "优化失败",
        message: error instanceof CompletionError ? error.message : "无法处理结果，请稍后再试。",
        primaryAction: { title: "打开扩展设置", onAction: openExtensionPreferences },
      });
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPendingMode(undefined);
    }
  }

  return (
    <List isLoading={selection === undefined || pendingMode !== undefined} filtering={false}>
      {selection === null && (
        <List.EmptyView
          icon={Icon.Text}
          title="未读取到选中的文字"
          description="请在原应用中选中文字，再运行「优化选中文字」。"
          actions={
            <ActionPanel>
              <Action.Push title="打开提示词设置" target={<PromptSettings />} />
            </ActionPanel>
          }
        />
      )}
      {selection &&
        modes.map(({ id, title, subtitle }) => (
          <List.Item
            key={id}
            title={title}
            subtitle={pendingMode === id ? "处理中…" : subtitle}
            actions={
              pendingMode === undefined ? (
                <ActionPanel>
                  <Action title={title} onAction={() => run(id)} />
                  <Action.Push title="打开提示词设置" target={<PromptSettings />} />
                </ActionPanel>
              ) : undefined
            }
          />
        ))}
    </List>
  );
}
