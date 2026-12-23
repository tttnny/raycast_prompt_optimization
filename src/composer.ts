import { spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { environment, getPreferenceValues } from "@raycast/api";
import { CompletionError } from "./completion";
import { optimize } from "./optimization";

interface EditorMessage {
  type?: string;
  text?: string;
  message?: string;
}

export async function editResult(source?: string): Promise<string | undefined> {
  const { editorAlwaysOnTop = true } = getPreferenceValues<Preferences.EditRewrite>();
  const args = [join(environment.supportPath, "editor-size.json")];
  if (!editorAlwaysOnTop) args.push("--normal-window");
  const panel = spawn(join(environment.assetsPath, "composer"), args);
  const controller = new AbortController();
  const failure = new CompletionError("无法打开编辑器，请重新构建扩展。");
  const write = (message: Record<string, unknown>) => {
    if (panel.exitCode !== null || panel.stdin.destroyed) return;
    panel.stdin.write(`${JSON.stringify(message)}\n`);
  };
  panel.stdin.on("error", () => panel.kill());

  const result = new Promise<string | undefined>((resolve, reject) => {
    let settled = false;
    const succeed = (value: string | undefined) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    panel.on("error", () => fail(failure));
    const reader = createInterface({ input: panel.stdout });
    panel.on("close", (code) => {
      reader.close();
      if (code !== 0) return fail(failure);
      succeed(undefined);
    });
    reader.on("line", (line) => {
      if (!line.trim()) return;
      let message: EditorMessage;
      try {
        message = JSON.parse(line);
      } catch {
        return fail(failure);
      }
      if (message.type === "result" && typeof message.text === "string") {
        if (!message.text.trim()) return fail(failure);
        succeed(message.text);
      } else if (message.type === "enhance" && typeof message.text === "string") {
        optimize(message.text, controller.signal)
          .then(({ output }) => write({ type: "enhanced", text: output }))
          .catch((error) => {
            if (controller.signal.aborted || panel.exitCode !== null) return;
            write({
              type: "error",
              message: error instanceof CompletionError ? error.message : "无法处理结果，请稍后再试。",
            });
          });
      }
    });

    write({ type: "init", text: source ?? "", replace: source !== undefined });
  });

  try {
    return await result;
  } finally {
    controller.abort();
    if (panel.exitCode === null) panel.kill();
  }
}
