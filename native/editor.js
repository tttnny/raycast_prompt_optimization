import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";

const submit = document.querySelector("#submit");
const send = (text) => window.webkit.messageHandlers.composer.postMessage(text);
document.querySelector("#cancel").onclick = () => send("");
document.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
  if (event.key === "Escape" || (event.metaKey && event.key === "w")) {
    event.preventDefault();
    send("");
  } else if (event.metaKey && event.key === "Enter") {
    event.preventDefault();
    submit.click();
  }
}, true);
document.addEventListener("click", (event) => {
  if (event.target.closest("a")) event.preventDefault();
});
document.addEventListener("drop", (event) => event.preventDefault());

window.loadResult = (text) => {
  const content = document.querySelector("#content");
  document.querySelector("#loading").remove();
  content.style.display = "flex";
  const editor = new Editor({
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
    onUpdate: ({ editor }) => { submit.disabled = !editor.getText().trim(); },
  });
  // Avoid normalizing untouched Markdown, including spacing around paths and commands.
  const initial = editor.state.doc;
  submit.disabled = !editor.getText().trim();
  submit.onclick = () => {
    if (initial.eq(editor.state.doc)) return send(text);
    const markdown = editor.getMarkdown();
    if (markdown.trim()) send(text.match(/^\s*/)[0] + markdown + text.match(/\s*$/)[0]);
  };
};
