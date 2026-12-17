import { spawn } from "node:child_process";
import { join } from "node:path";
import { environment, getPreferenceValues } from "@raycast/api";
import { CompletionError } from "./completion";
import { optimize } from "./optimization";

export async function editResult(source: string): Promise<string | undefined> {
  const { editorAlwaysOnTop = true } = getPreferenceValues<Preferences.EditRewrite>();
  const args = [join(environment.supportPath, "editor-size.json")];
  if (!editorAlwaysOnTop) args.push("--normal-window");
  const panel = spawn(join(environment.assetsPath, "composer"), args);
  const controller = new AbortController();
  const failure = new CompletionError("无法打开编辑器，请重新构建扩展。");
  let data = "";
  panel.stdout.setEncoding("utf8").on("data", (chunk) => (data += chunk));
  panel.stdin.on("error", () => panel.kill());

  const result = new Promise<string | undefined>((resolve, reject) => {
    panel.on("error", () => reject(failure));
    panel.on("close", (code) => {
      if (code !== 0) return reject(failure);
      if (!data) return resolve(undefined);
      try {
        const text = JSON.parse(data);
        if (typeof text !== "string" || !text.trim()) throw failure;
        resolve(text);
      } catch {
        reject(failure);
      }
    });
  });
  try {
    return await Promise.race([
      result,
      optimize(source, controller.signal).then(({ output }) => {
        panel.stdin.end(JSON.stringify(output) + "\n");
        return result;
      }),
    ]);
  } finally {
    controller.abort();
    if (panel.exitCode === null) panel.kill();
  }
}
