import { Action, ActionPanel, Detail, Form, showToast, Toast } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { defaultPrompts, ENHANCE_PROMPT_INPUT_PLACEHOLDER, type PromptTemplates } from "./prompts";
import { loadSavedPrompts, savePrompts } from "./saved-prompts";

export default function PromptSettings() {
  const [prompts, setPrompts] = useState<PromptTemplates | null>();
  const [userError, setUserError] = useState<string>();
  const saving = useRef(false);

  useEffect(() => {
    let active = true;
    void loadSavedPrompts()
      .then((saved) => {
        if (active) setPrompts(saved ?? defaultPrompts);
      })
      .catch(() => {
        if (active) setPrompts(null);
      });
    return () => {
      active = false;
    };
  }, []);

  async function save(values: PromptTemplates) {
    if (saving.current) return;
    if (values.user.trim() && !values.user.includes(ENHANCE_PROMPT_INPUT_PLACEHOLDER)) {
      setUserError(`用户提示词模板需包含 ${ENHANCE_PROMPT_INPUT_PLACEHOLDER} 占位符，或留空以恢复内置模板。`);
      return;
    }
    setUserError(undefined);
    saving.current = true;
    const next: PromptTemplates = {
      system: values.system.trim() ? values.system : defaultPrompts.system,
      user: values.user.trim() ? values.user : defaultPrompts.user,
    };
    try {
      await savePrompts(next);
      setPrompts((current) => ({
        system: current?.system === values.system ? next.system : current?.system ?? next.system,
        user: current?.user === values.user ? next.user : current?.user ?? next.user,
      }));
      await showToast({ style: Toast.Style.Success, title: "已保存提示词" });
    } catch {
      await showToast({ style: Toast.Style.Failure, title: "无法保存提示词，请重试" });
    } finally {
      saving.current = false;
    }
  }

  if (prompts === undefined) return <Detail isLoading />;
  if (prompts === null) return <Detail markdown="无法读取提示词，请关闭页面后重试。" />;

  return (
    <Form
      navigationTitle="提示词设置"
      actions={
        <ActionPanel>
          <Action.SubmitForm title="保存提示词" onSubmit={save} />
          <Action
            title="填入内置提示词"
            onAction={() => {
              setUserError(undefined);
              setPrompts(defaultPrompts);
            }}
          />
        </ActionPanel>
      }
    >
      <Form.TextArea
        id="system"
        title="系统提示词 (system)"
        value={prompts.system}
        onChange={(system) => setPrompts((current) => ({ ...(current ?? prompts), system }))}
      />
      <Form.TextArea
        id="user"
        title="用户提示词模板 (user)"
        error={userError}
        value={prompts.user}
        onChange={(user) => {
          if (userError) setUserError(undefined);
          setPrompts((current) => ({ ...(current ?? prompts), user }));
        }}
      />
      <Form.Description
        text={`这里编辑的是编程提示词优化发送的系统提示词与用户提示词模板。用户提示词模板中用 ${ENHANCE_PROMPT_INPUT_PLACEHOLDER} 表示选中的原文；留空并保存可恢复对应的内置提示词。`}
      />
    </Form>
  );
}
