import { useState } from "react";
import { Button, Dialog, DialogTrigger, Popover } from "react-aria-components";
import type { EditorSettings } from "./MclEditor";
import { useTranslation } from "react-i18next";
import {
  captureShortcut,
  defaultPlaygroundShortcuts,
  formatShortcut,
  shortcutActionIDs,
} from "./keyboardShortcuts";
import type { ShortcutActionID } from "./keyboardShortcuts";

type Props = {
  settings: EditorSettings;
  onChange: (settings: EditorSettings) => void;
};

export function PlaygroundSettingsDialog({ settings, onChange }: Props) {
  const { t } = useTranslation();
  const [recording, setRecording] = useState<ShortcutActionID>();
  const [shortcutError, setShortcutError] = useState("");
  const shortcutLabels: Record<ShortcutActionID, string> = {
    commandPalette: t("shortcutCommandPalette"),
    quickOpen: t("shortcutQuickOpen"),
    toggleExplorer: t("shortcutToggleExplorer"),
    showProblems: t("shortcutShowProblems"),
  };

  function capture(action: ShortcutActionID, event: React.KeyboardEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") {
      setRecording(undefined);
      setShortcutError("");
      return;
    }
    const shortcut = captureShortcut(event.nativeEvent);
    if (!shortcut) {
      setShortcutError(t("shortcutInvalid"));
      return;
    }
    const conflict = shortcutActionIDs.some(
      (otherAction) => otherAction !== action && settings.shortcuts[otherAction] === shortcut,
    );
    if (conflict) {
      setShortcutError(t("shortcutDuplicate"));
      return;
    }
    onChange({ ...settings, shortcuts: { ...settings.shortcuts, [action]: shortcut } });
    setRecording(undefined);
    setShortcutError("");
  }

  return (
    <DialogTrigger
      onOpenChange={(open) => {
        if (!open) {
          setRecording(undefined);
          setShortcutError("");
        }
      }}
    >
      <Button className="playground-settings-trigger" aria-label={t("settings")}>
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="M2 7h4m5 0h11M2 17h11m5 0h4" />
          <circle cx="8.5" cy="7" r="2.5" />
          <circle cx="15.5" cy="17" r="2.5" />
        </svg>
      </Button>
      <Popover placement="bottom end" className="playground-popover">
        <Dialog aria-label={t("settings")} className="playground-more-menu playground-settings">
          <div className="playground-dialog-header">
            <h2>{t("settings")}</h2>
            <Button slot="close" aria-label={t("close")}>
              ×
            </Button>
          </div>
          <label className="playground-setting">
            {t("colorScheme")}
            <select
              value={settings.theme}
              onChange={(event) => {
                const theme = event.currentTarget.value as EditorSettings["theme"];
                onChange({ ...settings, theme });
              }}
            >
              <option value="system">{t("system")}</option>
              <option value="light">{t("light")}</option>
              <option value="dark">{t("dark")}</option>
            </select>
          </label>
          <label className="playground-setting">
            {t("indentationWidth")}
            <select
              value={settings.tabSize}
              onChange={(event) => {
                const tabSize = Number(event.currentTarget.value) as 2 | 4;
                onChange({ ...settings, tabSize });
              }}
            >
              <option value={2}>2</option>
              <option value={4}>4</option>
            </select>
          </label>
          <label className="playground-setting">
            {t("fontSize")}
            <input
              type="range"
              min={12}
              max={20}
              step={2}
              value={settings.fontSize}
              aria-label={t("fontSize")}
              onChange={(event) => {
                const fontSize = Number(event.currentTarget.value) as EditorSettings["fontSize"];
                onChange({ ...settings, fontSize });
              }}
            />
            <output>{settings.fontSize}px</output>
          </label>
          <label className="playground-setting">
            <input
              type="checkbox"
              checked={settings.lineWrapping}
              onChange={(event) =>
                onChange({ ...settings, lineWrapping: event.currentTarget.checked })
              }
            />
            {t("lineWrapping")}
          </label>
          <label className="playground-setting">
            <input
              type="checkbox"
              checked={settings.lineNumbers}
              onChange={(event) =>
                onChange({ ...settings, lineNumbers: event.currentTarget.checked })
              }
            />
            {t("lineNumbers")}
          </label>
          <label className="playground-setting">
            <input
              type="checkbox"
              checked={settings.vim}
              onChange={(event) => onChange({ ...settings, vim: event.currentTarget.checked })}
            />
            {t("vim")}
          </label>
          <section className="playground-shortcuts" aria-label={t("shortcuts")}>
            <h3>{t("shortcuts")}</h3>
            {shortcutActionIDs.map((action) => (
              <div className="playground-shortcut-setting" key={action}>
                <span>{shortcutLabels[action]}</span>
                <Button
                  onPress={() => {
                    setRecording(action);
                    setShortcutError("");
                  }}
                  onKeyDown={(event) => recording === action && capture(action, event)}
                  aria-label={`${shortcutLabels[action]}: ${recording === action ? t("shortcutPressKey") : formatShortcut(settings.shortcuts[action])}`}
                  aria-pressed={recording === action}
                >
                  {recording === action
                    ? t("shortcutPressKey")
                    : formatShortcut(settings.shortcuts[action])}
                </Button>
              </div>
            ))}
            {shortcutError && <p role="alert">{shortcutError}</p>}
            <Button
              onPress={() => {
                onChange({ ...settings, shortcuts: defaultPlaygroundShortcuts });
                setRecording(undefined);
                setShortcutError("");
              }}
            >
              {t("shortcutReset")}
            </Button>
          </section>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
