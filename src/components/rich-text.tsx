// Rich text stored as Markdown: a visual editor with a toolbar, a raw Markdown mode
// and a preview. `MarkdownText` renders it (no raw HTML, so it is safe to show anyone's text).
import { askText } from "@/lib/confirm";
import { useState, type ReactNode } from "react";
import { useEditor, useEditorState, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import {
  Bold,
  Italic,
  Strikethrough,
  Heading2,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Code,
  Link2,
  Undo2,
  Redo2,
  PenLine,
  FileCode2,
  Eye,
} from "lucide-react";

type Mode = "editor" | "markdown" | "preview";

export function MarkdownText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`md ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function Tool({
  label,
  active = false,
  disabled = false,
  onRun,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onRun: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`rte-tool${active ? " on" : ""}`}
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the cursor in the text while clicking.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onRun}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      heading: e.isActive("heading"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();
  const link = () => {
    if (s.link) {
      chain().extendMarkRange("link").unsetLink().run();
      return;
    }
    void askText("Adicionar link", {
      description: "Cole o endereço da página. O texto selecionado vira o link.",
      placeholder: "https://…",
      type: "text",
      confirmLabel: "Adicionar",
    }).then((url) => {
      if (!url) return;
      const href = /^(https?:|mailto:|tel:)/i.test(url) ? url : `https://${url}`;
      chain().extendMarkRange("link").setLink({ href }).run();
    });
  };
  return (
    <div className="rte-tools" role="toolbar" aria-label="Formatação">
      <Tool label="Negrito (⌘B)" active={s.bold} onRun={() => chain().toggleBold().run()}>
        <Bold />
      </Tool>
      <Tool label="Itálico (⌘I)" active={s.italic} onRun={() => chain().toggleItalic().run()}>
        <Italic />
      </Tool>
      <Tool label="Tachado" active={s.strike} onRun={() => chain().toggleStrike().run()}>
        <Strikethrough />
      </Tool>
      <span className="rte-sep" />
      <Tool
        label="Título"
        active={s.heading}
        onRun={() => chain().toggleHeading({ level: 3 }).run()}
      >
        <Heading2 />
      </Tool>
      <Tool label="Lista" active={s.bullet} onRun={() => chain().toggleBulletList().run()}>
        <List />
      </Tool>
      <Tool
        label="Lista numerada"
        active={s.ordered}
        onRun={() => chain().toggleOrderedList().run()}
      >
        <ListOrdered />
      </Tool>
      <Tool label="Checklist" active={s.task} onRun={() => chain().toggleTaskList().run()}>
        <ListChecks />
      </Tool>
      <span className="rte-sep" />
      <Tool label="Citação" active={s.quote} onRun={() => chain().toggleBlockquote().run()}>
        <Quote />
      </Tool>
      <Tool label="Código" active={s.code} onRun={() => chain().toggleCode().run()}>
        <Code />
      </Tool>
      <Tool label={s.link ? "Remover link" : "Link"} active={s.link} onRun={link}>
        <Link2 />
      </Tool>
      <span className="rte-sep" />
      <Tool label="Desfazer" disabled={!s.undo} onRun={() => chain().undo().run()}>
        <Undo2 />
      </Tool>
      <Tool label="Refazer" disabled={!s.redo} onRun={() => chain().redo().run()}>
        <Redo2 />
      </Tool>
    </div>
  );
}

/**
 * A form field: the Markdown goes in a hidden input called `name`.
 * Not inside a <label>: a click in the text would press the first toolbar button.
 */
export function RichTextField({
  label,
  name,
  defaultValue = "",
  placeholder = "",
}: {
  label: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const [mode, setMode] = useState<Mode>("editor");
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [3] },
        underline: false,
        link: { openOnClick: false, autolink: true },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder }),
      Markdown,
    ],
    content: defaultValue,
    contentType: "markdown",
    editorProps: { attributes: { class: "md rte-content", "aria-label": label } },
    onUpdate: ({ editor: e }) => setValue(e.getMarkdown()),
  });

  function switchTo(next: Mode) {
    // Bring raw Markdown edits back into the visual editor.
    if (next === "editor" && mode !== "editor" && editor)
      editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
    setMode(next);
    if (next === "editor") requestAnimationFrame(() => editor?.commands.focus("end"));
  }

  const modes: [Mode, string, ReactNode][] = [
    ["editor", "Editor", <PenLine key="e" />],
    ["markdown", "Markdown", <FileCode2 key="m" />],
    ["preview", "Visualizar", <Eye key="p" />],
  ];
  return (
    <div className="field rte-field">
      <div className="rte-label">
        <span>{label}</span>
        <div className="rte-modes" role="tablist" aria-label="Modo de edição">
          {modes.map(([id, text, icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              className={mode === id ? "on" : ""}
              onClick={() => switchTo(id)}
            >
              {icon}
              <span>{text}</span>
            </button>
          ))}
        </div>
      </div>
      <input type="hidden" name={name} value={value} />
      <div className="rte">
        <div className="rte-head">
          {mode === "editor" && editor ? (
            <Toolbar editor={editor} />
          ) : (
            <span className="rte-hint">
              {mode === "markdown"
                ? "**negrito**  *itálico*  ~~tachado~~  - lista  1. numerada  - [ ] tarefa  [link](https://…)"
                : "Como vai aparecer no chamado"}
            </span>
          )}
        </div>
        <div hidden={mode !== "editor"}>
          <EditorContent editor={editor} />
        </div>
        {mode === "markdown" && (
          <textarea
            className="rte-source"
            value={value}
            placeholder={placeholder}
            onChange={(e) => setValue(e.target.value)}
            aria-label={`${label} em Markdown`}
            autoFocus
          />
        )}
        {mode === "preview" &&
          (value.trim() ? (
            <MarkdownText text={value} className="rte-preview" />
          ) : (
            <p className="rte-preview rte-empty">Nada para mostrar ainda.</p>
          ))}
      </div>
    </div>
  );
}
