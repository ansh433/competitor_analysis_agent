const DISMISSED_KEY = "compass-onboarding-dismissed";
const REVIEWED_KEY = "compass-onboarding-reviewed-dossier";

/** Per-device: the getting-started checklist was closed. */
export function isChecklistDismissed(): boolean {
  return window.localStorage.getItem(DISMISSED_KEY) === "1";
}

export function dismissChecklist(): void {
  window.localStorage.setItem(DISMISSED_KEY, "1");
}

/** Per-device: the user has opened a completed dossier at least once. */
export function hasReviewedDossier(): boolean {
  return window.localStorage.getItem(REVIEWED_KEY) === "1";
}

export function markDossierReviewed(): void {
  window.localStorage.setItem(REVIEWED_KEY, "1");
}
