// Shared Firestore collection names and document defaults.
// Keep this module free of Firebase imports so it can be reused by server code.
export const COLLECTIONS = Object.freeze({
  users: "users",
  installations: "installations",
  scans: "scans",
  scanJobs: "scanJobs",
});

export const SUBCOLLECTIONS = Object.freeze({
  settings: "settings",
  repositories: "repositories",
  projects: "projects",
  findings: "findings",
});

export const SCAN_MODES = Object.freeze({
  ALL: "all",
  SELECTED: "selected",
});

export const SCAN_STATUSES = Object.freeze({
  QUEUED: "queued",
  RUNNING: "running",
  COMPLETED: "completed",
  PARTIAL: "partial",
  FAILED: "failed",
});

export const JOB_STATUSES = Object.freeze({
  PENDING: "pending",
  PROCESSING: "processing",
  COMPLETED: "completed",
  FAILED: "failed",
});

export function installationDocumentId(installationId) {
  const id = Number(installationId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GitHub installation ID");
  }

  return String(id);
}

export function repositoryDocumentId(repositoryId) {
  const id = Number(repositoryId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GitHub repository ID");
  }

  return String(id);
}

export function createDefaultScanningSettings(overrides = {}) {
  return {
    scanMode: SCAN_MODES.ALL,
    enabled: true,
    schedule: "weekly",
    timezone: "Asia/Colombo",
    preferredDay: "MONDAY",
    preferredHour: 2,
    notificationsEnabled: true,
    ...overrides,
  };
}

export function createRepositoryRecord(repository, overrides = {}) {
  if (!repository || !Number.isSafeInteger(Number(repository.id))) {
    throw new Error("A valid GitHub repository is required");
  }

  return {
    repositoryId: Number(repository.id),
    name: repository.name,
    fullName: repository.fullName,
    url: repository.url,
    defaultBranch: repository.defaultBranch,
    private: Boolean(repository.private),
    language: repository.language ?? null,
    enabled: true,
    selectedForScanning: true,
    lastScannedAt: null,
    lastScanStatus: null,
    ...overrides,
  };
}

export function createScanJobRecord({
  installationId,
  ownerUserId,
  trigger = "manual",
  scanMode = SCAN_MODES.ALL,
  repositoryIds = [],
  scheduledAt = null,
}) {
  if (!ownerUserId || typeof ownerUserId !== "string") {
    throw new Error("ownerUserId is required");
  }

  if (!["scheduled", "manual", "webhook"].includes(trigger)) {
    throw new Error("Invalid scan trigger");
  }

  if (![SCAN_MODES.ALL, SCAN_MODES.SELECTED].includes(scanMode)) {
    throw new Error("Invalid scan mode");
  }

  if (!Array.isArray(repositoryIds)) {
    throw new Error("repositoryIds must be an array");
  }

  return {
    installationId: Number(installationDocumentId(installationId)),
    ownerUserId,
    trigger,
    status: JOB_STATUSES.PENDING,
    scanMode,
    repositoryIds: scanMode === SCAN_MODES.SELECTED
      ? repositoryIds.map(repositoryDocumentId).map(Number)
      : [],
    scheduledAt,
    startedAt: null,
    completedAt: null,
    attempts: 0,
    error: null,
  };
}
