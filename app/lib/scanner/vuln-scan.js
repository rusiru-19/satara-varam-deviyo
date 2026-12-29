
const OSV_API = "https://api.osv.dev/v1/querybatch";
const BATCH_SIZE = 100;

function getFixedVersions(vulnerability, packageName, ecosystem) {
  const fixedVersions = new Set();

  for (const affected of vulnerability.affected ?? []) {
    if (
      affected.package?.name !== packageName ||
      affected.package?.ecosystem !== ecosystem
    ) {
      continue;
    }

    for (const range of affected.ranges ?? []) {
      for (const event of range.events ?? []) {
        if (event.fixed) {
          fixedVersions.add(event.fixed);
        }
      }
    }
  }

  return [...fixedVersions];
}

function getSeverity(vulnerability) {
  const severityEntry = vulnerability.severity?.find(
    (entry) => entry.type === "CVSS_V3" || entry.type === "CVSS_V4"
  );

  return {
    score: severityEntry?.score ?? null,
    databaseSeverity:
      vulnerability.database_specific?.severity ?? null,
  };
}

function normalizeVulnerability(vulnerability, dependency) {
  return {
    id: vulnerability.id,
    aliases: vulnerability.aliases ?? [],
    summary: vulnerability.summary ?? "No summary available",
    details: vulnerability.details ?? null,

    published: vulnerability.published ?? null,
    modified: vulnerability.modified ?? null,

    severity: getSeverity(vulnerability),

    affectedRanges: (vulnerability.affected ?? [])
      .filter(
        (affected) =>
          affected.package?.name === dependency.name &&
          affected.package?.ecosystem === dependency.ecosystem
      )
      .flatMap((affected) => affected.ranges ?? []),

    fixedVersions: getFixedVersions(
      vulnerability,
      dependency.name,
      dependency.ecosystem
    ),

    references: vulnerability.references ?? [],
  };
}

async function queryOSV(dependencies) {
  const queries = dependencies.map((dependency) => ({
    package: {
      name: dependency.name,
      ecosystem: dependency.ecosystem,
    },
    version: dependency.version,
  }));

  const response = await fetch(OSV_API, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ queries }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `OSV API request failed: HTTP ${response.status}`
    );
  }

  const data = await response.json();

  if (!Array.isArray(data.results)) {
    throw new Error("Invalid response received from OSV");
  }

  return data.results;
}

export async function scanDependencies(dependencies = []) {
  if (!Array.isArray(dependencies)) {
    throw new Error("Dependencies must be an array");
  }

  const supportedEcosystems = new Set(["npm", "PyPI"]);

  const scannable = [];
  const skipped = [];

  for (const dependency of dependencies) {
    if (
      !dependency.name ||
      typeof dependency.name !== "string" ||
      !dependency.version ||
      typeof dependency.version !== "string" ||
      !supportedEcosystems.has(dependency.ecosystem)
    ) {
      skipped.push({
        name: dependency.name ?? "unknown",
        version: dependency.version ?? null,
        ecosystem: dependency.ecosystem ?? null,
        reason: !dependency.version
          ? "Exact version unavailable"
          : "Unsupported ecosystem or invalid package",
      });

      continue;
    }

    scannable.push(dependency);
  }

  const findings = [];
  const errors = [];

  for (let start = 0; start < scannable.length; start += BATCH_SIZE) {
    const batch = scannable.slice(start, start + BATCH_SIZE);

    try {
      const results = await queryOSV(batch);

      if (results.length !== batch.length) {
        throw new Error("OSV returned an unexpected result count");
      }

      results.forEach((result, index) => {
        const dependency = batch[index];

        const vulnerabilities = (result.vulns ?? []).map(
          (vulnerability) =>
            normalizeVulnerability(vulnerability, dependency)
        );

        findings.push({
          ...dependency,
          vulnerabilities,
          vulnerable: vulnerabilities.length > 0,
        });
      });
    } catch (error) {
      errors.push({
        batchStart: start,
        batchSize: batch.length,
        message:
          error instanceof Error
            ? error.message
            : "OSV request failed",
      });
    }
  }

  const vulnerableDependencies = findings.filter(
    (dependency) => dependency.vulnerable
  );

  const totalVulnerabilities = findings.reduce(
    (total, dependency) =>
      total + dependency.vulnerabilities.length,
    0
  );

  return {
    success: errors.length === 0,
    provider: "OSV.dev",

    summary: {
      totalChecked: findings.length,
      totalSkipped: skipped.length,
      vulnerablePackages: vulnerableDependencies.length,
      totalVulnerabilities,
      failedBatches: errors.length,
    },

    findings,
    skipped,
    errors,
  };
}
