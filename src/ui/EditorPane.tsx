import React from "react";
import Editor from "@monaco-editor/react";
import { useStore } from "./store";
import { useSettingsStore } from "./settingsStore";

function guessLanguage(filePath: string) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".mts") || lower.endsWith(".cts")) return "typescript";
  if (lower.endsWith(".ts")) return "typescript";
  if (lower.endsWith(".tsx")) return "typescript";
  if (lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "javascript";
  if (lower.endsWith(".js")) return "javascript";
  if (lower.endsWith(".jsx")) return "javascript";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".mdx")) return "markdown";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".scss")) return "scss";
  if (lower.endsWith(".html")) return "html";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".go")) return "go";
  if (lower.endsWith(".rs")) return "rust";
  if (lower.endsWith(".java")) return "java";
  if (lower.endsWith(".sh") || lower.endsWith(".bash") || lower.endsWith(".zsh")) return "shell";
  if (lower.endsWith(".toml")) return "toml";
  if (lower.endsWith(".sql")) return "sql";
  if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
  return "plaintext";
}

export function EditorPane() {
  const tabs = useStore((s) => s.tabs);
  const active = useStore((s) => s.activeFilePath);
  const setActive = useStore((s) => s.setActive);
  const setTabContent = useStore((s) => s.setTabContent);
  const closeTab = useStore((s) => s.closeTab);
  const markSaved = useStore((s) => s.markSaved);

  const editorFontSize = useSettingsStore((s) => s.editorFontSize);
  const editorWordWrap = useSettingsStore((s) => s.editorWordWrap);

  const tab = tabs.find((t) => t.path === active) || null;

  React.useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      const isSave = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s";
      if (!isSave) return;
      if (!tab) return;
      e.preventDefault();
      await window.ace.fs.writeFile(tab.path, tab.content);
      markSaved(tab.path, tab.content);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tab, markSaved]);

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", minHeight: 0 }}>
      <div className="tabs">
        {tabs.map((t) => (
          <div key={t.path} className={`tab ${t.path === active ? "tabActive" : ""}`} onClick={() => setActive(t.path)}>
            <span className={`dot ${t.dirty ? "dotDirty" : ""}`} />
            <span className="tabName" title={t.path}>
              {t.name}
            </span>
            <button
              className="btn"
              style={{ padding: "4px 8px" }}
              onClick={(e) => {
                e.stopPropagation();
                closeTab(t.path);
              }}
              title="Close"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
      <div className="editorWrap">
        {!tab ? (
          <div className="muted" style={{ padding: 12 }}>
            Open a project, then click a file to edit.
          </div>
        ) : (
          <Editor
            height="100%"
            beforeMount={(monaco) => {
              monaco.editor.defineTheme("ace-monokai", {
                base: "vs-dark",
                inherit: true,
                // Monaco tokens vary by language; define a broad Monokai-ish mapping.
                rules: [
                  { token: "comment", foreground: "75715E" },
                  { token: "comment.doc", foreground: "75715E" },
                  { token: "comment.documentation", foreground: "75715E" },

                  { token: "string", foreground: "E6DB74" },
                  { token: "string.escape", foreground: "AE81FF" },
                  { token: "string.escape.invalid", foreground: "F92672" },
                  { token: "regexp", foreground: "AE81FF" },

                  { token: "number", foreground: "AE81FF" },
                  { token: "constant.numeric", foreground: "AE81FF" },
                  { token: "constant.language", foreground: "AE81FF" },
                  { token: "constant.character", foreground: "AE81FF" },

                  { token: "keyword", foreground: "F92672" },
                  { token: "keyword.control", foreground: "F92672" },
                  { token: "keyword.operator", foreground: "F92672" },

                  { token: "operator", foreground: "F92672" },
                  { token: "delimiter", foreground: "F8F8F2" },
                  { token: "delimiter.bracket", foreground: "F8F8F2" },

                  { token: "type", foreground: "66D9EF" },
                  { token: "type.identifier", foreground: "66D9EF" },
                  { token: "type.keyword", foreground: "66D9EF" },
                  { token: "predefined.type", foreground: "66D9EF" },

                  { token: "function", foreground: "A6E22E" },
                  { token: "function.declaration", foreground: "A6E22E" },
                  { token: "support.function", foreground: "A6E22E" },

                  { token: "variable", foreground: "F8F8F2" },
                  { token: "variable.predefined", foreground: "FD971F" },
                  { token: "variable.parameter", foreground: "FD971F" },

                  { token: "identifier", foreground: "F8F8F2" },

                  { token: "namespace", foreground: "F8F8F2" },
                  { token: "class", foreground: "66D9EF" },
                  { token: "interface", foreground: "66D9EF" },
                  { token: "enum", foreground: "66D9EF" },
                  { token: "struct", foreground: "66D9EF" },
                  { token: "module", foreground: "F8F8F2" },

                  { token: "tag", foreground: "F92672" },
                  { token: "attribute.name", foreground: "A6E22E" },
                  { token: "attribute.value", foreground: "E6DB74" },

                  { token: "invalid", foreground: "F8F8F2", background: "F92672" }
                ],
                colors: {
                  "editor.background": "#272822",
                  "editor.foreground": "#f8f8f2",
                  "editorLineHighlightBackground": "#2d2e27",
                  "editorLineNumber.foreground": "#75715e",
                  "editorLineNumber.activeForeground": "#f8f8f2",
                  "editor.selectionBackground": "#49483e",
                  "editor.inactiveSelectionBackground": "#3e3d32",
                  "editorCursor.foreground": "#f8f8f2",
                  "editorWhitespace.foreground": "#3e3d32",
                  "editorIndentGuide.background1": "#3e3d32",
                  "editorIndentGuide.activeBackground1": "#49483e",

                  "editorBracketMatch.background": "#49483e",
                  "editorBracketMatch.border": "#a6e22e",

                  "editorSuggestWidget.background": "#272822",
                  "editorSuggestWidget.border": "#3e3d32",
                  "editorSuggestWidget.foreground": "#f8f8f2",
                  "editorSuggestWidget.selectedBackground": "#49483e",

                  "editorHoverWidget.background": "#272822",
                  "editorHoverWidget.border": "#3e3d32",

                  "editorWidget.background": "#272822",
                  "editorWidget.border": "#3e3d32",

                  "editorGutter.background": "#272822"
                }
              });
            }}
            theme={"ace-monokai"}
            language={guessLanguage(tab.path)}
            value={tab.content}
            onChange={(val) => setTabContent(tab.path, val ?? "")}
            options={{
              minimap: { enabled: false },
              fontSize: editorFontSize,
              fontFamily:
                'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
              cursorSmoothCaretAnimation: "on",
              renderLineHighlight: "line",
              // TS/JS semantic tokens can override classic token colors; disable for a closer Monokai look.
              "semanticHighlighting.enabled": false,
              wordWrap: editorWordWrap ? "on" : "off",
              smoothScrolling: true,
              scrollBeyondLastLine: false
            }}
          />
        )}
      </div>
    </div>
  );
}

