# Firestore data model

Dependency Guardian uses Cloud Firestore. All writes and sensitive reads are performed by trusted server code using the Firebase Admin SDK. GitHub App private keys and installation access tokens must never be stored in Firestore.

## Collections

```
users/{userId}
users/{userId}/settings/scanning

installations/{installationId}
installations/{installationId}/repositories/{repositoryId}

scans/{scanId}
scans/{scanId}/projects/{projectId}
scans/{scanId}/findings/{findingId}

scanJobs/{jobId}
```

## Document shapes

### users/{userId}

- `githubUsername`: string
- `email`: string | null
- `createdAt`, `updatedAt`: Firestore Timestamp

The document ID is the Firebase Authentication UID. Do not use a GitHub username as the user document ID.

### users/{userId}/settings/scanning

- `scanMode`: `all` | `selected` (default: `all`)
- `enabled`: boolean (default: true)
- `schedule`: `weekly`
- `timezone`: IANA timezone (default: `Asia/Colombo`)
- `preferredDay`: weekday name (default: `MONDAY`)
- `preferredHour`: integer 0–23 (default: 2)
- `notificationsEnabled`: boolean
- `updatedAt`: Timestamp

When mode is `all`, scan every repository currently accessible to the installation. When mode is `selected`, scan only repository documents whose `selectedForScanning` and `enabled` fields are true.

### installations/{installationId}

- `installationId`: number
- `account`: GitHub login string
- `accountType`: `User` | `Organization`
- `repositorySelection`: `all` | `selected`
- `ownerUserId`: Firebase Auth UID
- `status`: `active` | `suspended` | `deleted`
- `createdAt`, `updatedAt`: Timestamp

The document ID is the string form of the GitHub installation ID. An installation can only be linked to a user after verifying the GitHub installation callback and the signed-in user.

### installations/{installationId}/repositories/{repositoryId}

- `repositoryId`: number
- `name`, `fullName`, `url`, `defaultBranch`: string
- `private`: boolean
- `language`: string | null
- `enabled`: boolean (default: true)
- `selectedForScanning`: boolean (default: true)
- `lastScannedAt`: Timestamp | null
- `lastScanStatus`: `success` | `partial` | `failed` | null
- `createdAt`, `updatedAt`: Timestamp

Repository metadata should be refreshed from GitHub. A repository removed from an installation should be marked unavailable or removed from the active repository list.

### scans/{scanId}

One immutable document per scan run.

- `installationId`: number
- `ownerUserId`: Firebase Auth UID
- `trigger`: `scheduled` | `manual` | `webhook`
- `status`: `queued` | `running` | `completed` | `partial` | `failed`
- `startedAt`, `completedAt`: Timestamp | null
- `summary`: counts for repositories, projects, dependencies, vulnerable packages, vulnerabilities and severity buckets
- `error`: string | null

Keep scan history immutable. Store large project and finding arrays in subcollections rather than one unbounded document.

### scans/{scanId}/projects/{projectId}

- `repositoryId`: number
- `repositoryName`: string
- `projectPath`: string
- `packageManager`: string | null
- `framework`: string | null
- `totalDependencies`: number
- `vulnerablePackages`: number
- `status`: `completed` | `partial` | `failed`

### scans/{scanId}/findings/{findingId}

- `repositoryId`: number
- `repositoryName`: string
- `packageName`, `installedVersion`, `ecosystem`: string
- `vulnerabilityId`: string
- `aliases`: string[]
- `summary`: string
- `severity`: `CRITICAL` | `HIGH` | `MEDIUM` | `LOW` | `UNKNOWN`
- `cvssScore`: number | null
- `affectedRanges`: array
- `fixedVersions`: string[]
- `providers`: string[]
- `references`: array
- `detectedAt`: Timestamp

Use a deterministic finding document ID (for example, a stable hash of repository ID, ecosystem, package name, installed version and vulnerability ID) to avoid duplicate findings within one scan.

### scanJobs/{jobId}

- `installationId`: number
- `ownerUserId`: Firebase Auth UID
- `trigger`: `scheduled` | `manual` | `webhook`
- `status`: `pending` | `processing` | `completed` | `failed`
- `scanMode`: `all` | `selected`
- `repositoryIds`: number[] (empty for all-repository jobs)
- `scheduledAt`, `startedAt`, `completedAt`: Timestamp | null
- `attempts`: number
- `error`: string | null

Workers must claim jobs transactionally, increment attempts, and use a lease/lock expiry so crashed workers do not leave jobs stuck forever. Enforce one active job per installation to avoid overlapping weekly scans.

## Scheduling and scan flow

1. A weekly scheduler finds active installations with scanning enabled.
2. It reads each user's scan settings and creates a pending job.
3. For `all`, the worker fetches the current installation repository list from GitHub. For `selected`, it reads selected repository documents.
4. The worker runs the existing dependency scanner.
5. It writes a scan summary, project documents and finding documents, then updates repository last-scan metadata.
6. It marks the job completed, partial or failed.

The cron trigger should enqueue work, not perform every repository scan inside the cron request. Use a durable worker/queue for long-running scans.

## Security and operational notes

- Firebase Admin SDK bypasses Firestore Security Rules; enforce Firebase Auth ownership and installation ownership in every server route.
- Client access is denied by the initial `firestore.rules`; add narrowly scoped authenticated read rules only after the auth flow is implemented.
- Never accept `ownerUserId` from an untrusted request body. Derive it from the verified server session.
- Do not store GitHub access tokens, app private keys, Firebase service-account private keys, or raw environment secrets in Firestore.
- Use server timestamps for audit fields and validate all enum values and numeric IDs.
- Firestore documents have size limits. Keep scan findings and projects in subcollections.
