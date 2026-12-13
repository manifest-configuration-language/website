import { Button, Dialog, DialogTrigger, Popover } from "react-aria-components";
import { useTranslation } from "react-i18next";
import type { EditorSettings } from "./MclEditor";
import { ProjectFileInput } from "./ProjectFileInput";
import { PlaygroundSettingsDialog } from "./PlaygroundSettingsDialog";
import { ProjectName } from "./ProjectName";
import { ProjectDraftPicker } from "./ProjectDraftPicker";
import type { DraftMetadata } from "./usePlaygroundPersistence";
import type { LoadedProject } from "./types";
import { formatAriaShortcut, formatShortcut } from "./keyboardShortcuts";

type Props = {
  outputCollapsed: boolean;
  onToggleOutput: () => void;
  name: string;
  draftId: string;
  drafts: DraftMetadata[];
  draftsLoaded: boolean;
  busy: boolean;
  renderPending: boolean;
  loadingProject: boolean;
  editorError: string;
  activePath: string;
  fileCount: number;
  projectSize: number;
  settings: EditorSettings;
  onSaveName: (name: string) => void;
  onCancel: () => void;
  onRun: () => void;
  onFormat: () => void;
  onShare: () => void;
  onOpenExamples: () => void;
  onOpenCommandPalette: () => void;
  onOpenDraft: (id: string) => void;
  onCreateDraft: () => void;
  onDuplicateDraft: () => void;
  onDeleteDraft: () => void;
  onLoadProject: (files: File[]) => Promise<LoadedProject>;
  onProjectLoaded: (project: LoadedProject) => Promise<boolean>;
  onFileError: (message: string) => void;
  onLoadingProjectChange: (loading: boolean) => void;
  onExportProject: () => Promise<void>;
  onSettingsChange: (settings: EditorSettings) => void;
};

export function WorkspaceHeader({
  outputCollapsed,
  onToggleOutput,
  name,
  draftId,
  drafts,
  draftsLoaded,
  busy,
  renderPending,
  loadingProject,
  editorError,
  activePath,
  fileCount,
  projectSize,
  settings,
  onSaveName,
  onCancel,
  onRun,
  onFormat,
  onShare,
  onOpenExamples,
  onOpenCommandPalette,
  onOpenDraft,
  onCreateDraft,
  onDuplicateDraft,
  onDeleteDraft,
  onLoadProject,
  onProjectLoaded,
  onFileError,
  onLoadingProjectChange,
  onExportProject,
  onSettingsChange,
}: Props) {
  const { t } = useTranslation();

  return (
    <header className="playground-header">
      <div className="playground-brand">
        <a href="/playground/capabilities/" aria-label={t("projectCapabilities")}>
          {t("playgroundTitle")}
        </a>
        <span aria-hidden="true" className="playground-brand-separator">
          /
        </span>
        <ProjectName name={name} disabled={!draftsLoaded || !draftId} onSave={onSaveName} />
      </div>
      <div className="playground-toolbar">
        <div className="playground-primary-actions" role="group" aria-label={t("editActions")}>
          <Button
            className="playground-run-button"
            data-stopping={busy || renderPending || undefined}
            onPress={busy || renderPending ? onCancel : onRun}
            isDisabled={
              !busy && !renderPending && (!draftsLoaded || loadingProject || Boolean(editorError))
            }
            aria-keyshortcuts={busy || renderPending ? undefined : "Control+Enter Meta+Enter"}
          >
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
              {busy || renderPending ? (
                <rect x="3" y="3" width="10" height="10" rx="1" />
              ) : (
                <path d="M3 2v12l11-6Z" />
              )}
            </svg>
            {t(busy || renderPending ? "stop" : "run")}
            <kbd aria-hidden="true">Ctrl/⌘ Enter</kbd>
          </Button>
          <Button
            onPress={onFormat}
            aria-keyshortcuts="Shift+Alt+F"
            isDisabled={
              !draftsLoaded ||
              busy ||
              renderPending ||
              loadingProject ||
              Boolean(editorError) ||
              !activePath.endsWith(".mcl")
            }
          >
            {t("formatSource")}
          </Button>
          <Button onPress={onShare} isDisabled={!draftsLoaded || busy || loadingProject}>
            {t("share")}
          </Button>
          <Button
            onPress={onOpenExamples}
            isDisabled={!draftsLoaded || busy || loadingProject}
            aria-haspopup="dialog"
          >
            {t("openExamples")}
          </Button>
        </div>
        <div className="playground-secondary-actions">
          <Button
            className="playground-command-button"
            aria-label={t("commandSearch")}
            onPress={onOpenCommandPalette}
            aria-keyshortcuts={formatAriaShortcut(settings.shortcuts.commandPalette)}
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="6.5" />
              <path d="m15 15 6 6" />
            </svg>
            <span>{t("commandSearch")}</span>
            <kbd>{formatShortcut(settings.shortcuts.commandPalette)}</kbd>
          </Button>
          <DialogTrigger>
            <Button className="playground-project-trigger" aria-label={t("projectMenu")}>
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
              </svg>
              <span>{t("projectMenu")}</span>
            </Button>
            <Popover placement="bottom end" className="playground-popover">
              <Dialog className="playground-more-menu" aria-label={t("projectMenu")}>
                {({ close }) => (
                  <>
                    <div className="playground-dialog-header">
                      <h2>{t("projectMenu")}</h2>
                      <Button slot="close" aria-label={t("close")}>
                        ×
                      </Button>
                    </div>
                    <ProjectDraftPicker
                      activeDraftId={draftId}
                      drafts={drafts}
                      disabled={!draftsLoaded || busy || loadingProject}
                      onOpenDraft={(id) => {
                        close();
                        onOpenDraft(id);
                      }}
                    />
                    <div className="playground-project-actions">
                      <Button
                        onPress={() => {
                          close();
                          onCreateDraft();
                        }}
                        isDisabled={!draftsLoaded || busy || loadingProject}
                      >
                        {t("commandNewProject")}
                      </Button>
                      <Button
                        onPress={() => {
                          close();
                          onDuplicateDraft();
                        }}
                        isDisabled={!draftsLoaded || busy || loadingProject}
                      >
                        {t("duplicateProject")}
                      </Button>
                      <Button
                        onPress={() => {
                          close();
                          onDeleteDraft();
                        }}
                        isDisabled={!draftsLoaded || busy || loadingProject}
                      >
                        {t("deleteProject")}
                      </Button>
                    </div>
                    <ProjectFileInput
                      fileCount={fileCount}
                      projectSize={projectSize}
                      onLoad={onLoadProject}
                      onLoaded={async (project) => {
                        const done = await onProjectLoaded(project);
                        if (done) close();
                        return done;
                      }}
                      onError={onFileError}
                      onLoading={onLoadingProjectChange}
                      onExport={onExportProject}
                      disabled={!draftsLoaded || busy || loadingProject || Boolean(editorError)}
                    />
                    <a href="/playground/capabilities/">{t("projectCapabilities")}</a>
                  </>
                )}
              </Dialog>
            </Popover>
          </DialogTrigger>
          <Button
            className="playground-output-collapse-control"
            aria-controls="output"
            aria-expanded={!outputCollapsed}
            aria-label={outputCollapsed ? t("showOutput") : t("hideOutput")}
            onPress={onToggleOutput}
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <rect x="2.5" y="4" width="19" height="16" rx="2" />
              <path d="M15 4v16" />
              <path d={outputCollapsed ? "m11 9-3 3 3 3" : "m8 9 3 3-3 3"} />
            </svg>
          </Button>
          <PlaygroundSettingsDialog settings={settings} onChange={onSettingsChange} />
        </div>
      </div>
    </header>
  );
}
