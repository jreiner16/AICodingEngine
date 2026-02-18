import React from "react";
import { FileTree } from "./FileTree";
import { EditorPane } from "./EditorPane";
import { TerminalPane } from "./TerminalPane";
import { ChatPane } from "./ChatPane";
import { useStore } from "./store";
import { useSettingsStore } from "./settingsStore";
import { SettingsModal } from "./SettingsModal";

export function App() {
  const projectRoot = useStore((s) => s.projectRoot);
  const setProject = useStore((s) => s.setProject);
  const setTree = useStore((s) => s.setTree);

  const [status, setStatus] = React.useState<string>("No project open.");
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [models, setModels] = React.useState<string[]>(["gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro"]);

  const appRef = React.useRef<HTMLDivElement | null>(null);
  const SPLIT = 6;
  const MIN_LEFT = 200;
  const MIN_RIGHT = 280;
  const MIN_CENTER = 320;
  const MIN_BOTTOM = 140;
  const MIN_TOP = 220;

  const [leftW, setLeftW] = React.useState(280);
  const [rightW, setRightW] = React.useState(420);
  const [bottomH, setBottomH] = React.useState(260);

  const apiKey = useSettingsStore((s) => s.apiKey);
  const model = useSettingsStore((s) => s.model);
  const setModel = useSettingsStore((s) => s.setModel);

  const openProject = async () => {
    const res = await window.ace.project.open();
    if (!res) return;
    setProject(res.root, res.tree);
    setStatus(`Opened: ${res.root}`);
  };

  const refreshTree = async () => {
    const res = await window.ace.project.refresh();
    if (!res) return;
    setTree(res.tree);
    setStatus("Refreshed file tree.");
  };

  React.useEffect(() => {
    window.ace.gemini
      .listModels({ apiKey: apiKey.trim() || undefined })
      .then((m: string[]) => {
        setModels(m);
        if (m.length > 0 && !m.includes(model)) setModel(m[0]);
      })
      .catch(() => setModels(["gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro"]));
  }, [apiKey, model, setModel]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isSettings = (e.metaKey || e.ctrlKey) && e.key === ",";
      if (!isSettings) return;
      e.preventDefault();
      setSettingsOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

  const startDrag = (kind: "left" | "right" | "bottom", e: React.MouseEvent) => {
    e.preventDefault();
    const el = appRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startLeft = leftW;
    const startRight = rightW;
    const startBottom = bottomH;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const width = rect.width;
      const height = rect.height;

      if (kind === "left") {
        const maxLeft = width - startRight - (SPLIT * 2 + MIN_CENTER);
        setLeftW(clamp(startLeft + dx, MIN_LEFT, Math.max(MIN_LEFT, maxLeft)));
      } else if (kind === "right") {
        const maxRight = width - startLeft - (SPLIT * 2 + MIN_CENTER);
        // drag right splitter: moving mouse right increases center, decreases right
        setRightW(clamp(startRight - dx, MIN_RIGHT, Math.max(MIN_RIGHT, maxRight)));
      } else {
        const maxBottom = height - (SPLIT + MIN_TOP);
        setBottomH(clamp(startBottom + dy, MIN_BOTTOM, Math.max(MIN_BOTTOM, maxBottom)));
      }
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div
      ref={appRef}
      className="app"
      style={{
        gridTemplateColumns: `${leftW}px ${SPLIT}px 1fr ${SPLIT}px ${rightW}px`,
        gridTemplateRows: `1fr ${SPLIT}px ${bottomH}px`,
        gridTemplateAreas: `"left vSplitL center vSplitR right" "left vSplitL hSplit vSplitR right" "left vSplitL bottom vSplitR right"`
      }}
    >
      <div className="panel left" style={{ gridArea: "left" }}>
        <div className="panelHeader">
          <div className="panelHeaderMain">
            <div className="panelTitle">Project</div>
            <div className="muted panelPath" style={{ fontSize: 10, marginTop: 2 }}>
              {projectRoot ? projectRoot : "Pick a folder to start"}
            </div>
          </div>
          <div className="row">
            <button className="btn btnPrimary" onClick={() => void openProject()}>
              Open
            </button>
            <button className="btn" onClick={() => void refreshTree()} disabled={!projectRoot}>
              Refresh
            </button>
          </div>
        </div>
        <div className="scroll">
          <FileTree />
        </div>
      </div>

      <div className="splitter v" style={{ gridArea: "vSplitL" }} onMouseDown={(e) => startDrag("left", e)} />
      <div className="splitter v" style={{ gridArea: "vSplitR" }} onMouseDown={(e) => startDrag("right", e)} />
      <div className="splitter h" style={{ gridArea: "hSplit" }} onMouseDown={(e) => startDrag("bottom", e)} />

      <div className="panel center" style={{ gridArea: "center" }}>
        <div className="panelHeader">
          <div className="panelTitle">Editor</div>
          <div className="muted" style={{ fontSize: 12 }}>
            Save: Ctrl/Cmd+S
          </div>
        </div>
        <EditorPane />
      </div>

      <div className="panel bottom" style={{ gridArea: "bottom" }}>
        <div className="panelHeader">
          <div className="panelTitle">Console</div>
          <div className="muted" style={{ fontSize: 12 }}>
            {status}
          </div>
        </div>
        <div className="terminalBody">
          <TerminalPane cwd={projectRoot ?? undefined} />
        </div>
      </div>

      <div className="panel right" style={{ gridArea: "right" }}>
        <ChatPane onOpenSettings={() => setSettingsOpen(true)} models={models} />
      </div>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} models={models} />
    </div>
  );
}

