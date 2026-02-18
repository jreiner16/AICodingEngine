import React from "react";
import { useSettingsStore } from "./settingsStore";
import { useStore } from "./store";
import { applyPatch, parsePatch } from "diff";

export function ChatPane(props: { onOpenSettings: () => void; models: string[] }) {
  const { onOpenSettings, models } = props;

  const apiKey = useSettingsStore((s) => s.apiKey);
  const model = useSettingsStore((s) => s.model);
  const setModel = useSettingsStore((s) => s.setModel);
  const systemPrompt = useSettingsStore((s) => s.systemPrompt);
  const repairPrompt = useSettingsStore((s) => s.repairPrompt);

  const projectRoot = useStore((s) => s.projectRoot);
  const activeFilePath = useStore((s) => s.activeFilePath);
  const tabs = useStore((s) => s.tabs);
  const tree = useStore((s) => s.tree);

  type UndoEntry = { abs: string; rel: string; prevExists: boolean; prevContent: string };
  const [undoEntries, setUndoEntries] = React.useState<UndoEntry[] | null>(null);

  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      role: "system",
      content: systemPrompt
    }
  ]);

  React.useEffect(() => {
    setMessages((prev) => {
      if (!prev.length || prev[0]?.role !== "system") return prev;
      if (prev[0].content === systemPrompt) return prev;
      return [{ ...prev[0], content: systemPrompt }, ...prev.slice(1)];
    });
  }, [systemPrompt]);
  const [input, setInput] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const visible = messages.filter((m) => m.role !== "system");

  const renderContent = (content: string) => {
    type Seg =
      | { type: "text"; text: string; key: string }
      | { type: "code"; info: string; code: string; key: string };

    const segs: Seg[] = [];
    const re = /```([^\n]*)\n([\s\S]*?)```/g;
    let last = 0;
    let i = 0;
    for (;;) {
      const m = re.exec(content);
      if (!m) break;
      if (m.index > last) segs.push({ type: "text", text: content.slice(last, m.index), key: `t${i++}` });
      segs.push({ type: "code", info: (m[1] ?? "").trim(), code: m[2] ?? "", key: `c${i++}` });
      last = m.index + m[0].length;
    }
    if (last < content.length) segs.push({ type: "text", text: content.slice(last), key: `t${i++}` });

    const renderDiff = (code: string) => {
      const lines = code.replace(/\n$/, "").split("\n");
      return (
        <pre className="codeBlock diffBlock">
          <code>
            {lines.map((line, idx) => {
              let cls = "diffLine";
              if (line.startsWith("+") && !line.startsWith("+++")) cls += " diffAdd";
              else if (line.startsWith("-") && !line.startsWith("---")) cls += " diffDel";
              else if (line.startsWith("@@")) cls += " diffHunk";
              else if (line.startsWith("diff ") || line.startsWith("index ") || line.startsWith("---") || line.startsWith("+++"))
                cls += " diffMeta";
              return (
                <div key={idx} className={cls}>
                  {line}
                </div>
              );
            })}
          </code>
        </pre>
      );
    };

    return (
      <div className="chatContent">
        {segs.map((s) => {
          if (s.type === "text") {
            return s.text.trim().length === 0 ? null : (
              <div key={s.key} className="chatText">
                {s.text}
              </div>
            );
          }

          const info = s.info.toLowerCase();
          const isDiff = info === "diff" || info === "patch";
          const isAce =
            info.startsWith("ace_update:") || info.startsWith("ace_create:") || info.startsWith("ace_delete:");

          const header =
            isAce ? s.info : isDiff ? "diff" : s.info ? s.info : "code";

          return (
            <div key={s.key} className="codeWrap">
              <div className="codeHeader">{header}</div>
              {isDiff ? renderDiff(s.code) : (
                <pre className={`codeBlock ${isAce ? "aceBlock" : ""}`}>
                  <code>{s.code}</code>
                </pre>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const resolveProjectPath = React.useCallback(
    (p: string) => {
      const raw = p.trim().replace(/^["']|["']$/g, "");
      if (!projectRoot) return raw;

      const clean = raw.replace(/^[ab]\//, "");
      if (clean.startsWith(projectRoot)) return clean;
      if (clean.startsWith("/")) return clean;

      const root = projectRoot.replace(/[\\\/]+$/, "");
      const sep = root.includes("\\") ? "\\" : "/";
      return root + sep + clean.replace(/^[\\\/]+/, "");
    },
    [projectRoot]
  );

  const applyAceUpdateBlocks = React.useCallback(
    async (
      assistantText: string,
      snapshots: Map<string, UndoEntry>
    ): Promise<{ applied: string[]; failed: Array<{ file: string; reason: string }> }> => {
      const applied: string[] = [];
      const failed: Array<{ file: string; reason: string }> = [];

      const blocks: Array<{ relPath: string; content: string }> = [];
      const deletes: string[] = [];

      // ```ace_update:path/to/file\n<content>\n```
      const re1 = /```ace_update:([^\n]+)\n([\s\S]*?)```/g;
      for (;;) {
        const m = re1.exec(assistantText);
        if (!m) break;
        blocks.push({ relPath: (m[1] ?? "").trim(), content: m[2] ?? "" });
      }

      // ```ace_create:path/to/file\n<content>\n``` (treated as writeFile as well)
      const re2 = /```ace_create:([^\n]+)\n([\s\S]*?)```/g;
      for (;;) {
        const m = re2.exec(assistantText);
        if (!m) break;
        blocks.push({ relPath: (m[1] ?? "").trim(), content: m[2] ?? "" });
      }

      // ```ace_delete:path/to/file```
      const re3 = /```ace_delete:([^\n]+)\n```/g;
      for (;;) {
        const m = re3.exec(assistantText);
        if (!m) break;
        deletes.push((m[1] ?? "").trim());
      }

      if (blocks.length === 0 && deletes.length === 0) return { applied, failed };

      for (const relPath of deletes) {
        const abs = resolveProjectPath(relPath);
        try {
          if (!snapshots.has(abs)) {
            const existed = await window.ace.fs.exists(abs);
            const prevContent = existed ? await window.ace.fs.readFile(abs) : "";
            snapshots.set(abs, { abs, rel: relPath, prevExists: existed, prevContent });
          }
          await window.ace.fs.deleteFile(abs);
          useStore.getState().closeTab(abs);
          applied.push(relPath);
        } catch (e) {
          failed.push({ file: relPath, reason: e instanceof Error ? e.message : String(e) });
        }
      }

      for (const b of blocks) {
        const abs = resolveProjectPath(b.relPath);
        try {
          if (!snapshots.has(abs)) {
            const existed = await window.ace.fs.exists(abs);
            const prevContent = existed ? await window.ace.fs.readFile(abs) : "";
            snapshots.set(abs, { abs, rel: b.relPath, prevExists: existed, prevContent });
          }
          await window.ace.fs.writeFile(abs, b.content.endsWith("\n") ? b.content : b.content + "\n");
          useStore.getState().syncTabFromDisk(abs, b.content.endsWith("\n") ? b.content : b.content + "\n");
          applied.push(b.relPath);
        } catch (e) {
          failed.push({ file: b.relPath, reason: e instanceof Error ? e.message : String(e) });
        }
      }

      return { applied, failed };
    },
    [resolveProjectPath]
  );

  const applyDiffFromAssistant = React.useCallback(
    async (
      assistantText: string,
      snapshots: Map<string, UndoEntry>
    ): Promise<{ applied: string[]; failed: Array<{ file: string; reason: string }> }> => {
      const applied: string[] = [];
      const failed: Array<{ file: string; reason: string }> = [];

      const toRel = (absPath: string) => {
        if (!projectRoot) return absPath;
        const normRoot = projectRoot.replace(/[\\\/]+$/, "");
        const normAbs = absPath.replace(/\\/g, "/");
        const norm = normRoot.replace(/\\/g, "/");
        if (normAbs === norm) return ".";
        if (normAbs.startsWith(norm + "/")) return normAbs.slice(norm.length + 1);
        return absPath;
      };

      const flattenTreeFiles = (nodes: FileNode[], out: string[]) => {
        for (const n of nodes) {
          if (n.kind === "file") out.push(n.path);
          else if (n.kind === "dir" && n.children?.length) flattenTreeFiles(n.children, out);
        }
      };

      const allFilesAbs: string[] = [];
      flattenTreeFiles(tree, allFilesAbs);

      const relToAbs = new Map<string, string>();
      for (const abs of allFilesAbs) {
        relToAbs.set(toRel(abs), abs);
      }

      const joinAbs = (root: string, rel: string) => {
        const r = root.replace(/[\\\/]+$/, "");
        const rr = rel.replace(/^[\\\/]+/, "");
        const sep = r.includes("\\") ? "\\" : "/";
        return r + sep + rr;
      };

      const cleanPatchPath = (p: string | undefined) => {
        const raw = (p ?? "").trim();
        if (!raw || raw === "/dev/null") return "";
        return raw.replace(/^[ab]\//, "");
      };

      const fenceRe = /```(?:diff|patch)\n([\s\S]*?)```/g;
      const blocks: string[] = [];
      for (;;) {
        const m = fenceRe.exec(assistantText);
        if (!m) break;
        blocks.push(m[1] ?? "");
      }
      if (blocks.length === 0) return { applied, failed };

      for (const block of blocks) {
        const text = block.endsWith("\n") ? block : block + "\n";
        let patches: ReturnType<typeof parsePatch> = [];
        try {
          patches = parsePatch(text);
        } catch (e) {
          failed.push({ file: "(unknown)", reason: e instanceof Error ? e.message : String(e) });
          continue;
        }

        for (const p of patches) {
          const oldFileName = (p as unknown as { oldFileName?: string }).oldFileName ?? "";
          const newFileName = (p as unknown as { newFileName?: string }).newFileName ?? "";
          const rel =
            cleanPatchPath((p as unknown as { newFileName?: string }).newFileName) ||
            cleanPatchPath((p as unknown as { oldFileName?: string }).oldFileName);
          if (!rel) {
            failed.push({ file: "(unknown)", reason: "Could not determine target file from patch." });
            continue;
          }

          const abs =
            relToAbs.get(rel) || (projectRoot ? joinAbs(projectRoot, rel) : relToAbs.get(rel) || rel /* best effort */);

          // Handle deletions explicitly (unified diff uses /dev/null as new file).
          if (newFileName.trim() === "/dev/null" && oldFileName.trim() && oldFileName.trim() !== "/dev/null") {
            try {
              if (!snapshots.has(abs)) {
                const existed = await window.ace.fs.exists(abs);
                const prevContent = existed ? await window.ace.fs.readFile(abs) : "";
                snapshots.set(abs, { abs, rel, prevExists: existed, prevContent });
              }
              await window.ace.fs.deleteFile(abs);
              useStore.getState().closeTab(abs);
              applied.push(rel);
            } catch (e) {
              failed.push({ file: rel, reason: e instanceof Error ? e.message : String(e) });
            }
            continue;
          }

          const existed = await window.ace.fs.exists(abs);
          let current = "";
          try {
            current = existed ? await window.ace.fs.readFile(abs) : "";
          } catch {
            current = "";
          }

          if (!snapshots.has(abs)) snapshots.set(abs, { abs, rel, prevExists: existed, prevContent: current });

          const next = applyPatch(current, p as never, { fuzzFactor: 3 });
          if (next === false) {
            failed.push({ file: rel, reason: "Patch did not apply cleanly (file may differ from expected)." });
            continue;
          }

          try {
            await window.ace.fs.writeFile(abs, next);
            useStore.getState().syncTabFromDisk(abs, next);
            applied.push(rel);
          } catch (e) {
            failed.push({ file: rel, reason: e instanceof Error ? e.message : String(e) });
          }
        }
      }

      return { applied, failed };
    },
    [projectRoot, tree]
  );

  const buildIdeContext = React.useCallback(async (): Promise<string> => {
    const toRel = (absPath: string) => {
      if (!projectRoot) return absPath;
      const normRoot = projectRoot.replace(/[\\\/]+$/, "");
      const normAbs = absPath.replace(/\\/g, "/");
      const norm = normRoot.replace(/\\/g, "/");
      if (normAbs === norm) return ".";
      if (normAbs.startsWith(norm + "/")) return normAbs.slice(norm.length + 1);
      return absPath;
    };

    const flattenTreeFiles = (nodes: FileNode[], out: string[]) => {
      for (const n of nodes) {
        if (n.kind === "file") out.push(n.path);
        else if (n.kind === "dir" && n.children?.length) flattenTreeFiles(n.children, out);
      }
    };

    const allFiles: string[] = [];
    flattenTreeFiles(tree, allFiles);
    allFiles.sort((a, b) => a.localeCompare(b));

    const openTabs = tabs.map((t) => `- ${t.dirty ? "*" : " "} ${toRel(t.path)}`).join("\n");
    const active = tabs.find((t) => t.path === activeFilePath) ?? null;

    const MAX_CHARS = 8000;
    const activeContent = active ? active.content.slice(0, MAX_CHARS) : "";
    const activeTruncated = active ? active.content.length > MAX_CHARS : false;

    // If user hasn't clicked a file yet, auto-attach the "most likely" code file.
    let autoAttachedPath: string | null = null;
    let autoAttachedContent: string | null = null;
    let autoAttachedTruncated = false;

    if (!active && tabs.length === 0 && allFiles.length > 0) {
      const preferredExt = [
        ".ts",
        ".tsx",
        ".js",
        ".jsx",
        ".json",
        ".md",
        ".css",
        ".html",
        ".py",
        ".go",
        ".rs",
        ".java",
        ".yml",
        ".yaml"
      ];
      const pick =
        allFiles.find((p) => preferredExt.some((ext) => p.toLowerCase().endsWith(ext))) ??
        allFiles.find((p) => !p.toLowerCase().endsWith(".png") && !p.toLowerCase().endsWith(".jpg") && !p.toLowerCase().endsWith(".jpeg")) ??
        allFiles[0]!;

      try {
        autoAttachedPath = pick;
        const text = await window.ace.fs.readFile(pick);
        autoAttachedContent = text.slice(0, MAX_CHARS);
        autoAttachedTruncated = text.length > MAX_CHARS;
      } catch {
        // ignore auto-attach errors; model still gets paths
      }
    }

    const MAX_FILES_LIST = 120;
    const filesPreview = allFiles.slice(0, MAX_FILES_LIST).map((p) => `- ${toRel(p)}`).join("\n");

    return [
      "IDE CONTEXT (read-only, for grounding):",
      `Project root: ${projectRoot ?? "(none)"}`,
      `Active file: ${activeFilePath ?? "(none)"}`,
      `Open tabs:\n${openTabs || "(none)"}`,
      `Project files (${allFiles.length}):\n${filesPreview || "(none)"}${allFiles.length > MAX_FILES_LIST ? `\n… (${allFiles.length - MAX_FILES_LIST} more)` : ""}`,
      active
        ? [
            "",
            `Active file content (${active.content.length} chars${activeTruncated ? `, showing first ${MAX_CHARS}` : ""}):`,
            "```",
            activeContent,
            "```"
          ].join("\n")
        : "",
      autoAttachedPath && autoAttachedContent != null
        ? [
            "",
            `Auto-attached file (no file was selected): ${toRel(autoAttachedPath)}${autoAttachedTruncated ? ` (showing first ${MAX_CHARS})` : ""}`,
            "```",
            autoAttachedContent,
            "```"
          ].join("\n")
        : "",
      "",
      "Guidance:",
      "- If you need more files, ask for a path from the project file list above.",
      "- If the user says the project only has one file, assume the auto-attached file is the target unless told otherwise.",
      "- Provide concrete code and file paths when suggesting changes."
    ]
      .filter(Boolean)
      .join("\n");
  }, [activeFilePath, projectRoot, tabs, tree]);

  const revertLastAIChanges = async () => {
    if (!undoEntries || undoEntries.length === 0) return;
    for (const e of undoEntries) {
      try {
        if (!e.prevExists) {
          await window.ace.fs.deleteFile(e.abs);
          useStore.getState().closeTab(e.abs);
        } else {
          await window.ace.fs.writeFile(e.abs, e.prevContent);
          useStore.getState().syncTabFromDisk(e.abs, e.prevContent);
        }
      } catch {
        // best-effort
      }
    }
    setUndoEntries(null);
    try {
      const refreshed = await window.ace.project.refresh();
      if (refreshed) useStore.getState().setTree(refreshed.tree);
    } catch {
      // ignore
    }
    setMessages((prev) => [...prev, { role: "assistant", content: "Reverted last AI changes." } satisfies ChatMessage]);
  };

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setErr(null);
    setBusy(true);
    setInput("");

    const history = messages.filter((m) => m.role !== "system");
    setMessages((prev) => [...prev, { role: "user", content: text } satisfies ChatMessage]);

    try {
      if (!apiKey.trim()) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "Please set a Gemini API key in your settings!" }
        ]);
        return;
      }

      const ideContext = await buildIdeContext();
      const messagesForModel: ChatMessage[] = [
        { role: "system", content: systemPrompt },
        { role: "system", content: ideContext },
        ...history,
        { role: "user", content: text }
      ];

      const out = await window.ace.gemini.chat({ apiKey: apiKey.trim(), model, messages: messagesForModel });
      setMessages((prev) => [...prev, { role: "assistant", content: out } satisfies ChatMessage]);

      // Apply explicit full-file updates first (most reliable), then try diffs.
      const snapshots = new Map<string, UndoEntry>();
      const aceRes = await applyAceUpdateBlocks(out, snapshots);
      const diffRes = await applyDiffFromAssistant(out, snapshots);

      const status = new Map<string, { applied: boolean; reasons: string[] }>();
      const markApplied = (file: string) => status.set(file, { applied: true, reasons: [] });
      const markFailed = (file: string, reason: string) => {
        const cur = status.get(file);
        if (cur?.applied) return;
        status.set(file, { applied: false, reasons: [...(cur?.reasons ?? []), reason] });
      };

      for (const f of aceRes.applied) markApplied(f);
      for (const f of diffRes.applied) markApplied(f);
      for (const f of aceRes.failed) markFailed(f.file, f.reason);
      for (const f of diffRes.failed) markFailed(f.file, f.reason);

      // If diffs failed, try a single repair pass: ask for an ace_update block for the first failing file.
      const failedEntries = [...status.entries()].filter(([, v]) => !v.applied);
      if (failedEntries.length > 0 && apiKey.trim()) {
        const [targetFile] = failedEntries[0];
        const abs = resolveProjectPath(targetFile);
        let current = "";
        try {
          current = await window.ace.fs.readFile(abs);
        } catch {
          current = "";
        }

        const repairMessages: ChatMessage[] = [
          {
            role: "system",
            content: repairPrompt
          },
          {
            role: "user",
            content: [
              `Target path: ${targetFile}`,
              "",
              "Current file content:",
              "```",
              current,
              "```",
              "",
              "Apply the intended changes from the assistant's previous response. If the previous response included a diff/patch, apply it conceptually to the current content.",
              "",
              "Previous assistant response:",
              "```",
              out,
              "```"
            ].join("\n")
          }
        ];

        try {
          const repaired = await window.ace.gemini.chat({ apiKey: apiKey.trim(), model, messages: repairMessages });
          const repRes = await applyAceUpdateBlocks(repaired, snapshots);
          for (const f of repRes.applied) markApplied(f);
          for (const f of repRes.failed) markFailed(f.file, f.reason);
        } catch (e) {
          markFailed(targetFile, e instanceof Error ? e.message : String(e));
        }
      }

      const applied = [...status.entries()].filter(([, v]) => v.applied).map(([k]) => k);
      const failed = [...status.entries()]
        .filter(([, v]) => !v.applied)
        .map(([file, v]) => ({ file, reason: v.reasons[v.reasons.length - 1] ?? "Failed to apply." }));

      if (applied.length > 0 || failed.length > 0) {
        const lines: string[] = [];
        if (applied.length > 0) lines.push(`Applied changes to:\n${applied.map((p) => `- ${p}`).join("\n")}`);
        if (failed.length > 0)
          lines.push(`Could not apply:\n${failed.map((f) => `- ${f.file}: ${f.reason}`).join("\n")}`);
        setMessages((prev) => [...prev, { role: "assistant", content: lines.join("\n\n") } satisfies ChatMessage]);
      }

      if (applied.length > 0 && snapshots.size > 0) {
        setUndoEntries([...snapshots.values()]);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chatWrap">
      <div className="panelHeader">
        <div className="panelTitle">Chat</div>
        <div className="row rowCanShrink">
          <select className="select selectInline" value={model} onChange={(e) => setModel(e.target.value)} title="Model">
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <button className="iconBtn" onClick={onOpenSettings} title="Settings (Ctrl/Cmd+,)">
            ⚙
          </button>
        </div>
      </div>
      {undoEntries && undoEntries.length ? (
        <div className="revertBar">
          <div className="muted" style={{ fontSize: 12 }}>
            Last AI changes applied ({undoEntries.length} files)
          </div>
          <button className="btn" onClick={() => void revertLastAIChanges()}>
            Revert
          </button>
        </div>
      ) : null}
      <div className="chatMessages scroll">
        {err ? (
          <div className="msg" style={{ borderColor: "rgba(251,113,133,0.6)", background: "rgba(251,113,133,0.08)" }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Error</div>
            <div className="muted">{err}</div>
          </div>
        ) : null}
        {visible.length === 0 ? (
          <div className="muted" style={{ padding: 8 }}>
            Set a Gemini API key in Settings, then ask something.
          </div>
        ) : null}
        {visible.map((m, idx) => (
          <div key={idx} className={`msg ${m.role === "user" ? "msgUser" : "msgAssistant"}`}>
            <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
              {m.role === "user" ? "You" : "Assistant"}
            </div>
            {renderContent(m.content)}
          </div>
        ))}
      </div>
      <div className="chatComposer">
        <textarea
          className="textarea"
          placeholder="Ask for code changes, debugging help, or refactors… (Enter to send, Shift+Enter for newline)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="muted" style={{ fontSize: 12 }}>
            Tip: Ctrl/Cmd+, opens Settings.
          </div>
          <button className={`btn btnPrimary`} onClick={() => void send()} disabled={busy}>
            {busy ? "Sending…" : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}

