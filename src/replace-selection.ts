export interface AppIdentity {
  path: string;
  bundleId?: string;
}

export interface SelectionSnapshot {
  text: string;
  app: AppIdentity;
}

export interface SelectionEnvironment {
  getFrontmostApplication: () => Promise<AppIdentity>;
  getSelectedText: () => Promise<string>;
  closeMainWindow: () => Promise<void>;
  copyToClipboard: (text: string) => Promise<void>;
  pasteText: (text: string) => Promise<void>;
  readClipboardText: () => Promise<string | undefined>;
  sleep?: (ms: number) => Promise<void>;
}

export interface ReplaceResult {
  status: "replaced" | "copied_app_changed" | "copied_paste_failed";
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function isSameApplication(a: AppIdentity | null | undefined, b: AppIdentity | null | undefined): boolean {
  if (!a || !b) return false;
  if (a.bundleId && b.bundleId) return a.bundleId === b.bundleId;
  return a.path === b.path;
}

/**
 * Reads the current selection with a brief retry to absorb transient Accessibility /
 * focus timing glitches in Electron and browser inputs right after hotkey activation.
 */
export async function readSelectionWithRetry(
  env: Pick<SelectionEnvironment, "getFrontmostApplication" | "getSelectedText" | "sleep">,
  options: { maxAttempts?: number; retryDelayMs?: number } = {},
): Promise<SelectionSnapshot | null> {
  const maxAttempts = options.maxAttempts ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 60;
  const sleep = env.sleep ?? defaultSleep;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const [app, text] = await Promise.all([env.getFrontmostApplication(), env.getSelectedText()]);
      if (text.trim()) {
        return { text, app: { path: app.path, bundleId: app.bundleId } };
      }
    } catch {
      // Retry once in case the target app briefly lost AX focus during command invocation.
    }
    if (attempt + 1 < maxAttempts) {
      await sleep(retryDelayMs);
    }
  }
  return null;
}

/**
 * Polls briefly until the original application regains frontmost status after closing Raycast,
 * avoiding premature Cmd+V delivery while macOS / Electron is still restoring window focus.
 */
export async function waitForApplicationFocus(
  env: Pick<SelectionEnvironment, "getFrontmostApplication" | "sleep">,
  targetApp: AppIdentity,
  options: { maxWaitMs?: number; pollIntervalMs?: number; settleDelayMs?: number } = {},
): Promise<boolean> {
  const maxWaitMs = options.maxWaitMs ?? 400;
  const pollIntervalMs = options.pollIntervalMs ?? 30;
  const settleDelayMs = options.settleDelayMs ?? 60;
  const sleep = env.sleep ?? defaultSleep;

  let elapsed = 0;
  while (true) {
    try {
      const frontmost = await env.getFrontmostApplication();
      if (isSameApplication(frontmost, targetApp)) {
        if (settleDelayMs > 0) await sleep(settleDelayMs);
        // Re-check once after settle delay in case the user switched apps during the buffer.
        const confirmed = await env.getFrontmostApplication().catch(() => null);
        return isSameApplication(confirmed, targetApp);
      }
    } catch {
      // Continue polling within the wait budget.
    }
    if (elapsed >= maxWaitMs) return false;
    const step = Math.min(pollIntervalMs, maxWaitMs - elapsed);
    await sleep(step);
    elapsed += step;
  }
}

/**
 * Replaces the selection in the original application without triggering a second
 * `getSelectedText()` call (which causes synthetic Cmd+C collisions and false negatives
 * in Electron, browser rich-text editors, and terminals).
 */
export async function replaceSelectionSafely(
  env: SelectionEnvironment,
  selection: SelectionSnapshot,
  output: string,
  options: { maxWaitMs?: number; pollIntervalMs?: number; settleDelayMs?: number } = {},
): Promise<ReplaceResult> {
  // Put the result on the clipboard first so it is always preserved as a fallback
  // and so Raycast's internal clipboard backup during paste also holds `output`.
  await env.copyToClipboard(output);
  await env.closeMainWindow();

  const focused = await waitForApplicationFocus(env, selection.app, options);
  if (!focused) {
    return { status: "copied_app_changed" };
  }

  try {
    await env.pasteText(output);
  } catch {
    await ensureClipboardHasText(env, output);
    return { status: "copied_paste_failed" };
  }

  await ensureClipboardHasText(env, output);
  return { status: "replaced" };
}

async function ensureClipboardHasText(
  env: Pick<SelectionEnvironment, "copyToClipboard" | "readClipboardText">,
  text: string,
): Promise<void> {
  try {
    if ((await env.readClipboardText()) !== text) {
      await env.copyToClipboard(text);
    }
  } catch {
    // Ignore clipboard read errors; best-effort copy already ran before paste.
  }
}
