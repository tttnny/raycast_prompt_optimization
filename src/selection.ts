import { spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";

export type PasteStatus = "replaced" | "changed" | "unsupported" | "failed";
export type SelectionSession = {
  text: string;
  replace: (output: string) => Promise<PasteStatus>;
  close: () => void;
};

export async function openSelection(assetsPath: string, edit = false): Promise<SelectionSession | "empty" | "unavailable"> {
  const child = spawn(join(assetsPath, "selection-helper"), edit ? ["--editor"] : []);
  const reader = createInterface({ input: child.stdout });
  const lines = reader[Symbol.asyncIterator]();
  const close = () => child.kill();
  child.on("error", () => reader.close());
  child.stdin.on("error", close);

  async function receive(): Promise<{ status: string; text?: string } | undefined> {
    const timer = setTimeout(() => {
      reader.close();
      close();
    }, 2000);
    try {
      const line = await lines.next();
      return line.done ? undefined : JSON.parse(line.value);
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  const message = await receive();
  if (message?.status !== "selected" || !message.text?.trim()) {
    close();
    return message?.status === "empty" ? message.status : "unavailable";
  }
  return {
    text: message.text,
    close,
    async replace(output: string) {
      child.stdin.end(JSON.stringify(output) + "\n");
      const result = await receive();
      const status = result?.status;
      return status === "replaced" || status === "changed" || status === "unsupported" ? status : "failed";
    },
  };
}
