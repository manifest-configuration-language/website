import type { ReactNode } from "react";
import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";

type Props = {
  children: ReactNode;
  showProblems: boolean;
  showResources: boolean;
  diagnosticsCount: number;
  onShowProblemsChange: (show: boolean) => void;
  onShowResourcesChange: (show: boolean) => void;
  showDiff: boolean;
  onShowDiffChange: (show: boolean) => void;
  showReferences: boolean;
  referenceCount: number;
  onCloseReferences: () => void;
  onOpenReferences: () => void;
  canCopyOutput: boolean;
  canDownloadOutput: boolean;
  canShowDiff: boolean;
  canShowResources: boolean;
  onCopyOutput: () => void;
  onDownloadOutput: () => void;
  orientation: "horizontal" | "vertical";
  onToggleOrientation: () => void;
};

export function WorkspaceOutputPane({
  children,
  showProblems,
  showResources,
  diagnosticsCount,
  onShowProblemsChange,
  onShowResourcesChange,
  showDiff,
  onShowDiffChange,
  showReferences,
  referenceCount,
  onCloseReferences,
  onOpenReferences,
  canCopyOutput,
  canDownloadOutput,
  canShowDiff,
  canShowResources,
  onCopyOutput,
  onDownloadOutput,
  orientation,
  onToggleOrientation,
}: Props) {
  const { t } = useTranslation();

  return (
    <div className="playground-result-panel">
      <div className="playground-result-toolbar">
        <div className="playground-result-tabs" role="group" aria-label={t("results")}>
          <Button
            aria-pressed={!showProblems && !showDiff && !showReferences && !showResources}
            onPress={() => {
              onCloseReferences();
              onShowResourcesChange(false);
              onShowProblemsChange(false);
              onShowDiffChange(false);
            }}
          >
            YAML
          </Button>
          <Button
            className="playground-resource-toggle"
            aria-pressed={!showProblems && !showDiff && !showReferences && showResources}
            onPress={() => {
              onCloseReferences();
              onShowProblemsChange(false);
              onShowDiffChange(false);
              onShowResourcesChange(true);
            }}
            isDisabled={!canShowResources}
          >
            {t("resource")}
          </Button>
          <Button
            aria-pressed={!showReferences && showProblems}
            onPress={() => {
              onCloseReferences();
              onShowProblemsChange(true);
              onShowDiffChange(false);
            }}
          >
            {t("problemsCount", { count: diagnosticsCount })}
          </Button>
          <Button
            aria-pressed={!showReferences && showDiff}
            onPress={() => {
              onCloseReferences();
              onShowProblemsChange(false);
              onShowDiffChange(true);
            }}
            isDisabled={!canShowDiff}
          >
            {t("diff")}
          </Button>
          {showReferences && (
            <Button aria-pressed="true" onPress={onOpenReferences}>
              {t("referencesCount", { count: referenceCount })}
            </Button>
          )}
        </div>
        <Button onPress={onCopyOutput} isDisabled={!canCopyOutput} aria-label={t("copy")}>
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="8" y="8" width="13" height="13" rx="2" />
            <path d="M5 16H3V3h13v2" />
          </svg>
        </Button>
        <Button
          onPress={onDownloadOutput}
          isDisabled={!canDownloadOutput}
          aria-label={t("download")}
        >
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
          </svg>
        </Button>
        <Button
          className="playground-layout-toggle"
          onPress={onToggleOrientation}
          aria-label={orientation === "vertical" ? t("arrangeSideBySide") : t("arrangeStacked")}
        >
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="2.5" y="4" width="19" height="16" rx="2" />
            <path d={orientation === "vertical" ? "M12 4v16" : "M3 12h18"} />
          </svg>
        </Button>
      </div>
      {children}
    </div>
  );
}
