
function normalizePackageName(name) {
  return name.toLowerCase().replace(/[-_.]+/g, "-");
}

function parseRequirements(content) {
  const dependencies = [];

  const lines = content.split(/\r?\n/);

  for (const originalLine of lines) {
    const line = originalLine.trim();

    if (!line || line.startsWith("#") || line.startsWith("-")) {
      continue;
    }

    // Ignore environment markers for now.
    const requirement = line.split(";")[0].trim();

    // Handle exact pins: package==1.2.3
    const exactMatch = requirement.match(
      /^([A-Za-z0-9_.-]+)==([A-Za-z0-9.!+_-]+)$/
    );

    if (exactMatch) {
      dependencies.push({
        name: normalizePackageName(exactMatch[1]),
        version: exactMatch[2],
        type: "dependency",
        source: "requirements.txt",
      });

      continue;
    }

    // Other version constraints are not exact installed versions.
    const nameMatch = requirement.match(/^([A-Za-z0-9_.-]+)/);

    if (nameMatch) {
      dependencies.push({
        name: normalizePackageName(nameMatch[1]),
        version: null,
        declaredRange: requirement.slice(nameMatch[1].length),
        type: "dependency",
        source: "requirements.txt",
      });
    }
  }

  return dependencies;
}

function parsePoetryLock(content) {
  const dependencies = [];

  // Poetry lockfiles use TOML.
  // This parser handles standard [[package]] sections.
  const sections = content.split(/^\[\[package\]\]\s*$/m).slice(1);

  for (const section of sections) {
    const nameMatch = section.match(/^name\s*=\s*"([^"]+)"/m);
    const versionMatch = section.match(/^version\s*=\s*"([^"]+)"/m);

    if (!nameMatch || !versionMatch) continue;

    dependencies.push({
      name: normalizePackageName(nameMatch[1]),
      version: versionMatch[1],
      type: "dependency",
      source: "poetry.lock",
    });
  }

  return dependencies;
}

export function extractPythonDependencies({
  requirementsContent = null,
  poetryLockContent = null,
}) {
  let dependencies = [];
  let source = null;

  if (poetryLockContent) {
    dependencies = parsePoetryLock(poetryLockContent);
    source = "poetry.lock";
  } else if (requirementsContent) {
    dependencies = parseRequirements(requirementsContent);
    source = "requirements.txt";
  } else {
    throw new Error("No supported Python dependency file found");
  }

  const uniqueDependencies = new Map();

  for (const dependency of dependencies) {
    const key = `${dependency.name}@${dependency.version ?? "unknown"}`;

    if (!uniqueDependencies.has(key)) {
      uniqueDependencies.set(key, dependency);
    }
  }

  const result = [...uniqueDependencies.values()];

  return {
    ecosystem: "PyPI",
    source,
    totalDependencies: result.length,
    dependencies: result,
  };
}
