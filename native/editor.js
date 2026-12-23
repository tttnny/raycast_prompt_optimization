import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";

const submit = document.querySelector("#submit");
const enhance = document.querySelector("#enhance");
const status = document.querySelector("#status");
const send = (message) => window.webkit.messageHandlers.composer.postMessage(message);
const cancel = () => send({ type: "cancel" });
document.querySelector("#cancel").onclick = cancel;
document.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
  if (event.key === "Escape" || (event.metaKey && event.key === "w")) {
    event.preventDefault();
    cancel();
  } else if (event.metaKey && event.key === "Enter") {
    event.preventDefault();
    submit.click();
  }
}, true);
document.addEventListener("click", (event) => {
  if (event.target.closest("a")) event.preventDefault();
});
document.addEventListener("drop", (event) => event.preventDefault());

let editor;
let baselineText = "";
let baselineDoc;
let enhancing = false;
let enhanced = false;

const outerWhitespace = (text) => [
  text.match(/^\s*/)?.[0] ?? "",
  text.match(/\s*$/)?.[0] ?? "",
];

const currentText = () => {
  if (baselineDoc && baselineDoc.eq(editor.state.doc)) return baselineText;
  const markdown = editor.getMarkdown();
  if (!markdown.trim()) return "";
  const [leading, trailing] = outerWhitespace(baselineText);
  return leading + markdown + trailing;
};

const refresh = () => {
  if (!editor || !baselineDoc) return;
  const empty = !editor.getText().trim();
  const modified = !baselineDoc.eq(editor.state.doc);
  submit.disabled = enhancing || empty;
  enhance.disabled = enhancing || empty || (enhanced && !modified);
};

const setStatus = (message) => {
  status.textContent = message;
};

const setEnhancing = (value) => {
  enhancing = value;
  enhance.textContent = value ? "正在增强…" : "增强提示词";
  editor.setEditable(!value, false);
  refresh();
};

window.loadInitial = (text, replace) => {
  const content = document.querySelector("#content");
  document.querySelector("#loading").remove();
  content.style.display = "flex";
  submit.textContent = replace ? "替换原选区　⌘↩" : "复制结果　⌘↩";
  editor = new Editor({
    element: content,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: false } }),
      Markdown.configure({ markedOptions: { breaks: true } }),
      TableKit, TaskList, TaskItem.configure({ nested: true }),
    ],
    content: text.trim(),
    contentType: "markdown",
    autofocus: "start",
    editorProps: {
      handlePaste: (_, event) => {
        const data = event.clipboardData;
        if (!data || editor.isActive("codeBlock") || editor.isActive("code")) return false;
        const markdown = data.getData("text/markdown") ||
          (!data.getData("text/html") && data.getData("text/plain"));
        if (!markdown || !/(^|\n)(#{1,6} |[-*+] |\d+\. |> |```)|\*\*.+?\*\*|`[^`]+`/.test(markdown)) return false;
        return editor.commands.insertContent(markdown, { contentType: "markdown" });
      },
    },
    onUpdate: () => {
      if (enhancing) return;
      setStatus("");
      refresh();
    },
  });
  // Avoid normalizing untouched Markdown, including spacing around paths and commands.
  baselineText = text;
  baselineDoc = editor.state.doc;
  enhanced = false;
  enhance.onclick = () => {
    if (enhance.disabled || !editor) return;
    const payload = currentText();
    if (!payload.trim()) return;
    setStatus("");
    setEnhancing(true);
    send({ type: "enhance", text: payload });
  };
  submit.onclick = () => {
    if (submit.disabled || !editor) return;
    const payload = currentText();
    if (payload.trim()) send({ type: "submit", text: payload });
  };
  refresh();
};

window.applyEnhanced = (text) => {
  if (!editor) return;
  editor.commands.setContent(text.trim(), { contentType: "markdown", emitUpdate: false });
  baselineText = text;
  baselineDoc = editor.state.doc;
  enhanced = true;
  setStatus("");
  setEnhancing(false);
  editor.commands.focus("start");
};

window.showEnhanceError = (message) => {
  if (!editor) return;
  setEnhancing(false);
  setStatus(message || "增强失败，请稍后再试。");
};
