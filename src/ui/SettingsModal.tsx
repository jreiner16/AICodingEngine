import React from "react";
import { useSettingsStore } from "./settingsStore";

export function SettingsModal(props: { open: boolean; onClose: () => void; models: string[] }) {
  const { open, onClose, models } = props;
  const apiKey = useSettingsStore((s) => s.apiKey);
  const model = useSettingsStore((s) => s.model);
  const editorFontSize = useSettingsStore((s) => s.editorFontSize);
  const editorWordWrap = useSettingsStore((s) => s.editorWordWrap);
  const systemPrompt = useSettingsStore((s) => s.systemPrompt);
  const repairPrompt = useSettingsStore((s) => s.repairPrompt);

  const setApiKey = useSettingsStore((s) => s.setApiKey);
  const setModel = useSettingsStore((s) => s.setModel);
  const setEditorFontSize = useSettingsStore((s) => s.setEditorFontSize);
  const setEditorWordWrap = useSettingsStore((s) => s.setEditorWordWrap);
  const setSystemPrompt = useSettingsStore((s) => s.setSystemPrompt);
  const setRepairPrompt = useSettingsStore((s) => s.setRepairPrompt);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modalBackdrop" onMouseDown={onClose} role="dialog" aria-modal="true" aria-label="Settings">
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHeader">
          <div className="modalTitle">Settings</div>
          <button className="iconBtn" onClick={onClose} title="Close">
            ✕
          </button>
        </div>

        <div className="modalBody">
          <div className="settingsSectionTitle">Gemini</div>
          <div className="settingRow">
            <div className="settingLabel">API key</div>
            <div className="settingControl">
              <input
                className="input"
                type="password"
                placeholder="AIza..."
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                autoComplete="off"
              />
              <div className="hint">Required for Chat.</div>
            </div>
          </div>
          <div className="settingRow">
            <div className="settingLabel">Default model</div>
            <div className="settingControl">
              <select className="select" value={model} onChange={(e) => setModel(e.target.value)}>
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="settingsSectionTitle">Editor</div>
          <div className="settingRow">
            <div className="settingLabel">Font size</div>
            <div className="settingControl settingInline">
              <input
                className="input"
                type="number"
                min={10}
                max={22}
                value={editorFontSize}
                onChange={(e) => setEditorFontSize(Number(e.target.value || 13))}
              />
            </div>
          </div>
          <div className="settingRow">
            <div className="settingLabel">Word wrap</div>
            <div className="settingControl">
              <label className="switch">
                <input type="checkbox" checked={editorWordWrap} onChange={(e) => setEditorWordWrap(e.target.checked)} />
                <span className="switchTrack" />
              </label>
            </div>
          </div>

          <div className="settingsSectionTitle">Prompts</div>
          <div className="settingRow">
            <div className="settingLabel">System prompt</div>
            <div className="settingControl">
              <textarea
                className="textarea"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                style={{ minHeight: 160 }}
              />
              <div className="hint">This is prepended to every chat request.</div>
            </div>
          </div>
          <div className="settingRow">
            <div className="settingLabel">Patch repair prompt</div>
            <div className="settingControl">
              <textarea
                className="textarea"
                value={repairPrompt}
                onChange={(e) => setRepairPrompt(e.target.value)}
                style={{ minHeight: 90 }}
              />
              <div className="hint">Used when the IDE asks the model to output a clean `ace_update` repair.</div>
            </div>
          </div>
        </div>

        <div className="modalFooter">
          <div className="hint">Tip: Press Esc to close. Shortcut: Ctrl/Cmd+,</div>
          <button className="btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

