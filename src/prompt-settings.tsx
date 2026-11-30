import { Action, ActionPanel, Detail, Form, showToast, Toast } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { defaultPrompts, type FullPrompts } from "./prompts";
import { loadSavedPrompts, savePrompts } from "./saved-prompts";

export default function PromptSettings() {
  const [prompts, setPrompts] = useState<FullPrompts | null>();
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

  async function save(values: FullPrompts) {
    if (saving.current) return;
    saving.current = true;
    const next = {
      tidy: values.tidy.trim() ? values.tidy : defaultPrompts.tidy,
      optimize: values.optimize.trim() ? values.optimize : defaultPrompts.optimize,
    };
    try {
      await savePrompts(next);
      setPrompts((current) => ({
        tidy: current?.tidy === values.tidy ? next.tidy : current?.tidy ?? next.tidy,
        optimize: current?.optimize === values.optimize ? next.optimize : current?.optimize ?? next.optimize,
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
          <Action title="填入内置提示词" onAction={() => setPrompts(defaultPrompts)} />
        </ActionPanel>
      }
    >
      <Form.TextArea
        id="tidy"
        title="结构化整理提示词"
        value={prompts.tidy}
        onChange={(tidy) => setPrompts((current) => ({ ...(current ?? prompts), tidy }))}
      />
      <Form.TextArea
        id="optimize"
        title="编程提示词优化的系统提示词"
        value={prompts.optimize}
        onChange={(optimize) => setPrompts((current) => ({ ...(current ?? prompts), optimize }))}
      />
      <Form.Description text="这里编辑的是系统提示词。编程提示词优化还会将原文填入内置模板。留空并保存可恢复对应的内置系统提示词。" />
    </Form>
  );
}
