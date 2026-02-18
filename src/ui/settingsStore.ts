import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "dark" | "light";

const DEFAULT_SYSTEM_PROMPT = [
  "You are an expert software engineer inside a lightweight IDE.",
  "You can and should write code, propose diffs, and give step-by-step implementation instructions.",
  "If you lack context (missing file contents, logs, repro steps), ask for exactly what you need instead of refusing.",
  "Only refuse requests that are clearly unsafe/illegal; otherwise be maximally helpful for coding tasks.",
  "",
  "When you want the IDE to actually edit files, prefer one of these output formats:",
  "- Preferred (most reliable, especially for deletions/large edits):",
  "  ```ace_update:relative/path/to/file",
  "  <full new file contents>",
  "  ```",
  "- To create a new file:",
  "  ```ace_create:relative/path/to/file",
  "  <full new file contents>",
  "  ```",
  "- To delete a file:",
  "  ```ace_delete:relative/path/to/file",
  "  ```",
  "- Also supported: unified diffs in ```diff``` fences with correct file paths and enough surrounding context lines."
].join("\n");

const DEFAULT_REPAIR_PROMPT =
  "You are a patch repair tool. Output ONLY one `ace_update:<path>` code fence containing the complete updated file content. No other text.";

type SettingsState = {
  theme: ThemeMode;
  apiKey: string;
  model: string;

  editorFontSize: number;
  editorWordWrap: boolean;

  systemPrompt: string;
  repairPrompt: string;

  setTheme: (theme: ThemeMode) => void;
  setApiKey: (apiKey: string) => void;
  setModel: (model: string) => void;
  setEditorFontSize: (size: number) => void;
  setEditorWordWrap: (wrap: boolean) => void;
  setSystemPrompt: (prompt: string) => void;
  setRepairPrompt: (prompt: string) => void;
};

function defaultTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: defaultTheme(),
      apiKey: "",
      model: "gemini-2.0-flash",

      editorFontSize: 13,
      editorWordWrap: true,

      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      repairPrompt: DEFAULT_REPAIR_PROMPT,

      setTheme: (theme) => set({ theme }),
      setApiKey: (apiKey) => set({ apiKey }),
      setModel: (model) => set({ model }),
      setEditorFontSize: (editorFontSize) => set({ editorFontSize }),
      setEditorWordWrap: (editorWordWrap) => set({ editorWordWrap }),
      setSystemPrompt: (systemPrompt) => set({ systemPrompt }),
      setRepairPrompt: (repairPrompt) => set({ repairPrompt })
    }),
    {
      name: "ace-settings-v1",
      partialize: (s) => ({
        theme: s.theme,
        apiKey: s.apiKey,
        model: s.model,
        editorFontSize: s.editorFontSize,
        editorWordWrap: s.editorWordWrap,
        systemPrompt: s.systemPrompt,
        repairPrompt: s.repairPrompt
      })
    }
  )
);

