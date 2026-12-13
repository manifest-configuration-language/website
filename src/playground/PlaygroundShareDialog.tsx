import { useState } from "react";
import type { PlaygroundProject } from "./usePlaygroundProject";
import { Button, Dialog, Heading, Input, Modal, ModalOverlay } from "react-aria-components";
import { useTranslation } from "react-i18next";

type Props = {
  snapshot: PlaygroundProject;
  sharing: boolean;
  shareURL: string;
  shareError: string;
  onClose: () => void;
  onShare: (excluded: ReadonlySet<string>) => void;
};

export function PlaygroundShareDialog({
  snapshot,
  sharing,
  shareURL,
  shareError,
  onClose,
  onShare,
}: Props) {
  const { t } = useTranslation();
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const paths = Object.keys(snapshot.files).sort();
  const bytes =
    snapshot.totalBytes - [...excluded].reduce((sum, path) => sum + snapshot.fileSizes[path], 0);
  function toggle(path: string) {
    setExcluded((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  return (
    <ModalOverlay
      className="playground-aria-overlay"
      isOpen
      isDismissable={!sharing}
      onOpenChange={(isOpen) => {
        if (!isOpen && !sharing) onClose();
      }}
    >
      <Modal className="playground-aria-modal">
        <Dialog aria-label={t("share")} className="playground-file-action">
          <Heading slot="title">{t("share")}</Heading>
          <p>{t(shareURL ? "shareAccessNotice" : "shareUploadNotice")}</p>
          {!shareURL && paths.length > 0 && (
            <fieldset className="playground-share-files" disabled={sharing}>
              <legend aria-live="polite">
                {t("sharedFilesSummary", {
                  count: paths.length + 1 - excluded.size,
                  bytes: bytes.toLocaleString(),
                })}
              </legend>
              <div>
                <label>
                  <input type="checkbox" checked disabled />
                  main.mcl
                </label>
                {paths.map((path) => (
                  <label key={path}>
                    <input
                      type="checkbox"
                      checked={!excluded.has(path)}
                      onChange={() => toggle(path)}
                    />
                    <span>{path}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {shareError && <p role="alert">{shareError}</p>}
          {shareURL && (
            <label className="playground-share-url-field">
              <span>{t("shareLinkLabel")}</span>
              <Input
                aria-label={t("shareLinkLabel")}
                value={shareURL}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
          )}
          <div className="playground-file-action-buttons">
            <Button isDisabled={sharing} onPress={onClose}>
              {t(shareURL ? "close" : "cancel")}
            </Button>
            <Button
              className="playground-run-button"
              isDisabled={sharing}
              onPress={() => onShare(excluded)}
            >
              {t(shareURL ? "copyShareLink" : "createShareLink")}
            </Button>
          </div>
          {sharing && <p role="status">{t("sharing")}</p>}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
