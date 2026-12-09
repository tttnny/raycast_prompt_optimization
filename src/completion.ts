import {
  buildEnhancePromptMessages,
  defaultPrompts,
  finalizeEnhancePromptText,
  type PromptTemplates,
} from "./prompts";

export interface CompletionSettings {
  endpoint: string;
  model: string;
  apiKey?: string;
  reasoningEffort?: "default" | "none" | "low" | "medium" | "high";
  prompts?: PromptTemplates;
}

interface CompletionResponse {
  choices?: Array<{
    finish_reason?: string;
    message?: { content?: unknown };
  }>;
}

export class CompletionError extends Error {}

function completionEndpoint(value: string): URL {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new CompletionError("请在扩展设置中填写完整的 API 地址。");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new CompletionError("请填写 HTTP 或 HTTPS 接口地址，把密钥单独填在 API 密钥一栏。");
  }
  return url;
}

function requestError(status: number): CompletionError {
  switch (status) {
    case 401:
    case 403:
      return new CompletionError(`服务拒绝访问（HTTP ${status}）。请检查 API 密钥和模型权限。`);
    case 404:
      return new CompletionError("找不到接口或模型（HTTP 404）。请检查 API 地址和模型名称。");
    case 429:
      return new CompletionError("请求受到限制（HTTP 429）。请检查服务额度，或稍后再试。");
    default:
      return new CompletionError(`服务返回 HTTP ${status}。请检查接口配置或稍后再试。`);
  }
}

export async function rewriteText(
  source: string,
  settings: CompletionSettings,
  signal?: AbortSignal,
): Promise<string> {
  const endpoint = completionEndpoint(settings.endpoint);
  const model = settings.model.trim();
  if (!model) throw new CompletionError("请在扩展设置中填写模型名称。");

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const apiKey = settings.apiKey?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const timeout = AbortSignal.timeout(60_000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const { reasoningEffort } = settings;
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        stream: false,
        reasoning_effort: reasoningEffort === "default" ? undefined : reasoningEffort,
        messages: buildEnhancePromptMessages(source.trim(), settings.prompts ?? defaultPrompts),
      }),
      signal: requestSignal,
      redirect: "manual",
    });
  } catch {
    if (timeout.aborted) throw new CompletionError("模型请求超时，请稍后再试。");
    throw new CompletionError("无法连接模型服务。请检查网络和 API 地址。");
  }
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel().catch(() => {});
    throw new CompletionError("接口地址发生跳转。请填写跳转后的完整地址。");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw requestError(response.status);
  }

  let result: CompletionResponse | null;
  try {
    result = (await response.json()) as CompletionResponse | null;
  } catch {
    if (timeout.aborted) throw new CompletionError("模型请求超时，请稍后再试。");
    throw new CompletionError("服务未返回完整的 JSON，请确认 API 地址支持 Chat Completions。");
  }
  const choice = result?.choices?.[0];
  if (choice?.finish_reason === "length") {
    throw new CompletionError("模型输出超过长度限制，请缩短选中的文字后再试。");
  }
  if (choice?.finish_reason === "content_filter") {
    throw new CompletionError("模型服务拦截了这次输出。");
  }
  const output = choice?.message?.content;
  if (typeof output !== "string" || !output.trim()) {
    throw new CompletionError("模型没有返回可用的正文，请检查模型配置。");
  }
  const enhanced = finalizeEnhancePromptText(output);
  if (!enhanced) {
    throw new CompletionError("模型没有返回可用的正文，请检查模型配置。");
  }
  const leadingWhitespace = source.match(/^\s*/)?.[0] ?? "";
  const trailingWhitespace = source.match(/\s*$/)?.[0] ?? "";
  return leadingWhitespace + enhanced + trailingWhitespace;
}
