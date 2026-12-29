
const DIRECT_TYPES = [
  ["dependencies", "dependency"],
  ["devDependencies", "devDependency"],
  ["optionalDependencies", "optionalDependency"],
  ["peerDependencies", "peerDependency"],
];

function getPackageNameFromPath(packagePath) {
  const match = packagePath.match(
    /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)$/
  );

  return match ? match[1] : null;
}

export function extractNpmDependencies(packageJsonContent, packageLockContent) {
  let manifest;
  let lockfile;

  try {
    manifest = JSON.parse(packageJsonContent);
    lockfile = JSON.parse(packageLockContent);
  } catch {
    throw new Error("Invalid package.json or package-lock.json");
  }

  if (!manifest || typeof manifest !== "object") {
    throw new Error("Invalid package.json format");
  }

  if (!lockfile || typeof lockfile !== "object") {
    throw new Error("Invalid package-lock.json format");
  }

  if (![2, 3].includes(lockfile.lockfileVersion)) {
    throw new Error(
      `Unsupported npm lockfile version: ${lockfile.lockfileVersion}`
    );
  }

  if (
    !lockfile.packages ||
    typeof lockfile.packages !== "object" ||
    Array.isArray(lockfile.packages)
  ) {
    throw new Error("Missing or invalid packages section in lockfile");
  }

  // Collect direct dependencies and their declared version ranges.
  const directDependencies = new Map();

  for (const [field, type] of DIRECT_TYPES) {
    const entries = manifest[field] ?? {};

    for (const [name, declaredRange] of Object.entries(entries)) {
      // Production dependencies take priority if a name appears twice.
      if (!directDependencies.has(name) || type === "dependency") {
        directDependencies.set(name, {
          type,
          declaredRange,
        });
      }
    }
  }

  const dependencies = [];

  for (const [packagePath, packageData] of Object.entries(lockfile.packages)) {
    if (!packagePath) continue;

    const pathName = getPackageNameFromPath(packagePath);

    if (!pathName || !packageData || typeof packageData !== "object") {
      continue;
    }

    if (typeof packageData.version !== "string" || !packageData.version) {
      continue;
    }

    // The lockfile's name field handles npm aliases correctly.
    const name = packageData.name || pathName;
    const direct = directDependencies.get(pathName);

    dependencies.push({
      name,
      version: packageData.version,
      type: direct ? direct.type : "transitive",
      declaredRange: direct?.declaredRange ?? null,
      packagePath,
    });
  }

  return {
    packageName: manifest.name || "unknown",
    packageVersion: manifest.version || "unknown",
    lockfileVersion: lockfile.lockfileVersion,
    totalDependencies: dependencies.length,
    dependencies,
  };
}
