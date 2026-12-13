import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { playgroundLocale } from "./playgroundI18n";
import type { PlaygroundProject } from "./usePlaygroundProject";
import { createProjectFragmentURL, createSharedProjectPayload } from "./projectShare";
import { createShortShare, ShareAPIError, ShareSizeError } from "./projectShareApi";

type CurrentRef<T> = { current: T };
type ProjectSnapshot = PlaygroundProject;

type Args = {
  activeDraftIdRef: CurrentRef<string>;
  projectRef: CurrentRef<ProjectSnapshot>;
  onNotice: (message: string) => void;
  onError: (cause: unknown) => void;
};

export function usePlaygroundSharing({ activeDraftIdRef, projectRef, onNotice, onError }: Args) {
  const { t } = useTranslation();
  const [review, setReview] = useState<{ draftId: string; snapshot: ProjectSnapshot }>();
  const [sharing, setSharing] = useState(false);
  const [shareURL, setShareURL] = useState("");
  const [shareError, setShareError] = useState("");

  const openShareDialog = useCallback(() => {
    setShareURL("");
    setShareError("");
    setReview({ draftId: activeDraftIdRef.current, snapshot: projectRef.current });
  }, [activeDraftIdRef, projectRef]);
  const closeShareDialog = useCallback(() => setReview(undefined), []);

  const shareProject = useCallback(
    async (excluded: ReadonlySet<string>) => {
      if (!review || sharing) return false;
      if (shareURL) {
        try {
          await navigator.clipboard.writeText(shareURL);
          onNotice(t("shareLinkCopied"));
        } catch {
          onNotice(t("shareCopyFailed"));
          return false;
        }
        return true;
      }
      setSharing(true);
      setShareError("");
      const { draftId, snapshot } = review;
      try {
        const payload = createSharedProjectPayload(snapshot, excluded);
        const shareURL = new URL(window.location.href);
        shareURL.hash = "";
        shareURL.searchParams.delete("example");
        let expiresAt: string | undefined;
        let usedFragment = false;
        try {
          const created = await createShortShare(payload, t, AbortSignal.timeout(15_000));
          shareURL.pathname = `/playground/s/${created.id}`;
          shareURL.searchParams.delete("s");
          expiresAt = created.expiresAt;
        } catch (apiCause) {
          try {
            const fallbackURL = await createProjectFragmentURL(payload, shareURL);
            shareURL.href = fallbackURL.href;
            usedFragment = true;
          } catch (cause) {
            if (apiCause instanceof ShareAPIError) {
              setShareError(apiCause.message);
              return false;
            }
            if (apiCause instanceof ShareSizeError) {
              setShareError(apiCause.message);
              return false;
            }
            setShareError(
              cause instanceof Error &&
                cause.message === "Shared project is too large for a URL link"
                ? t("shareFallbackTooLarge")
                : t("shareLinkGenerationFailed"),
            );
            return false;
          }
        }
        setShareURL(shareURL.href);
        if (
          excluded.size === 0 &&
          activeDraftIdRef.current === draftId &&
          projectRef.current === snapshot
        )
          history.replaceState(null, "", shareURL);
        try {
          await navigator.clipboard.writeText(shareURL.href);
          onNotice(
            expiresAt
              ? t("shareLinkCopiedUntil", {
                  date: new Intl.DateTimeFormat(playgroundLocale, { dateStyle: "long" }).format(
                    new Date(expiresAt),
                  ),
                })
              : t(usedFragment ? "shareLinkFragment" : "shareLinkCopied"),
          );
        } catch {
          onNotice(t("shareCopyFailed"));
        }
        return true;
      } catch (cause) {
        onError(cause);
        return false;
      } finally {
        setSharing(false);
      }
    },
    [activeDraftIdRef, onError, onNotice, projectRef, review, sharing, shareURL, t],
  );

  return {
    review,
    sharing,
    shareURL,
    shareError,
    openShareDialog,
    closeShareDialog,
    shareProject,
  };
}
