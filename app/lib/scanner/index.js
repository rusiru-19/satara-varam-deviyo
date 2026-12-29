
import "server-only";

import { getInstallationClient } from "../github/installation";
import { scanDependencies } from "./vuln-scan";
import { detectRepositoryEcosystem } from "./detector";
import { extractNpmDependencies } from "./npm";
import { extractPythonDependencies } from "./python";

async function getBlobContent(octokit, owner, repo, sha) {
  const { data } = await octokit.request(
    "GET /repos/{owner}/{repo}/git/blobs/{file_sha}",
    {
      owner,
      repo,
      file_sha: sha,
    }
  );

  if (data.encoding !== "base64") {
    throw new Error("Unsupported GitHub blob encoding");
  }

  return Buffer.from(data.content, "base64").toString("utf8");
}

function getDirectory(filePath) {
  const parts = filePath.split("/");
  parts.pop();
  return parts.join("/");
}

function joinPath(directory, filename) {
  return directory ? `${directory}/${filename}` : filename;
}

async function mapWithConcurrency(items, limit, callback) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const index = nextIndex++;

      if (index >= items.length) return;

      results[index] = await callback(items[index], index);
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(limit, items.length) },
      () => worker()
    )
  );

  return results;
}

export async function scanRepository({
  installationId,
  repositoryId,
}) {
  if (
    !Number.isSafeInteger(Number(installationId)) ||
    Number(installationId) <= 0 ||
    !Number.isSafeInteger(Number(repositoryId)) ||
    Number(repositoryId) <= 0
  ) {
    throw new Error("Invalid installation ID or repository ID");
  }

  const octokit = await getInstallationClient(Number(installationId));

  // 1. Identify the repository.
  const { data: repository } = await octokit.request(
    "GET /repositories/{repository_id}",
    {
      repository_id: Number(repositoryId),
    }
  );

  const owner = repository.owner.login;
  const repo = repository.name;
  const defaultBranch = repository.default_branch;

  // 2. Get the latest commit on the default branch.
  const { data: reference } = await octokit.request(
    "GET /repos/{owner}/{repo}/git/ref/{ref}",
    {
      owner,
      repo,
      ref: `heads/${defaultBranch}`,
    }
  );

  const { data: commit } = await octokit.request(
    "GET /repos/{owner}/{repo}/git/commits/{commit_sha}",
    {
      owner,
      repo,
      commit_sha: reference.object.sha,
    }
  );

  // 3. Retrieve the complete repository tree.
  const { data: tree } = await octokit.request(
    "GET /repos/{owner}/{repo}/git/trees/{tree_sha}",
    {
      owner,
      repo,
      tree_sha: commit.tree.sha,
      recursive: "1",
    }
  );

  if (tree.truncated) {
    throw new Error(
      "Repository tree is too large. Complete scanning is not available for this repository yet."
    );
  }

  const files = tree.tree.filter(
    (item) => item.type === "blob" && item.path
  );

  const filePaths = files.map((file) => file.path);

  // 4. Detect repository ecosystems.
  const detection = detectRepositoryEcosystem(filePaths);

  const fileMap = new Map(
    files.map((file) => [file.path, file])
  );

  // 5. Identify supported dependency files.
  const directories = new Map();

  for (const file of detection.dependencyFiles) {
    const directory = getDirectory(file.path);

    if (!directories.has(directory)) {
      directories.set(directory, {
        directory,
        files: {},
      });
    }

    const group = directories.get(directory);

    if (file.packageManager === "npm") {
        const current = group.files.npm;

    if (
        !current ||
        file.path.endsWith("npm-shrinkwrap.json")
    ) {
        group.files.npm = file.path;
    }
    }
    if (file.packageManager === "pip") {
      group.files.requirements = file.path;
    }

    if (file.packageManager === "poetry") {
      group.files.poetry = file.path;
    }
  }

  const scanTargets = [...directories.values()];

  // 6. Download and extract dependencies.
  const scanResults = await mapWithConcurrency(
    scanTargets,
    5,
    async (target) => {
      const result = {
        directory: target.directory || "/",
        dependencies: [],
        errors: [],
      };

      try {
        const npmLockPath = target.files.npm;

        if (npmLockPath) {
          const packageJsonPath = joinPath(
            target.directory,
            "package.json"
          );

          const packageJsonFile = fileMap.get(packageJsonPath);
          const lockFile = fileMap.get(npmLockPath);

          if (!packageJsonFile) {
            result.errors.push(
              "package.json not found beside npm lockfile"
            );
          } else {
            const [packageJsonContent, packageLockContent] =
              await Promise.all([
                getBlobContent(
                  octokit,
                  owner,
                  repo,
                  packageJsonFile.sha
                ),
                getBlobContent(
                  octokit,
                  owner,
                  repo,
                  lockFile.sha
                ),
              ]);

            const extracted = extractNpmDependencies(
              packageJsonContent,
              packageLockContent
            );

            result.dependencies.push(
              ...extracted.dependencies.map((dependency) => ({
                ...dependency,
                ecosystem: "npm",
                directory: result.directory,
              }))
            );
          }
        }

        const poetryFile = target.files.poetry
          ? fileMap.get(target.files.poetry)
          : null;

        const requirementsFile = target.files.requirements
          ? fileMap.get(target.files.requirements)
          : null;

        if (poetryFile || requirementsFile) {
          const [poetryContent, requirementsContent] =
            await Promise.all([
              poetryFile
                ? getBlobContent(
                    octokit,
                    owner,
                    repo,
                    poetryFile.sha
                  )
                : Promise.resolve(null),

              requirementsFile
                ? getBlobContent(
                    octokit,
                    owner,
                    repo,
                    requirementsFile.sha
                  )
                : Promise.resolve(null),
            ]);

          const extracted = extractPythonDependencies({
            poetryLockContent: poetryContent,
            requirementsContent,
          });

          result.dependencies.push(
            ...extracted.dependencies.map((dependency) => ({
              ...dependency,
              ecosystem: "PyPI",
              directory: result.directory,
            }))
          );
        }
      } catch (error) {
        result.errors.push(
          error instanceof Error
            ? error.message
            : "Dependency extraction failed"
        );
      }

      return result;
    }
  );

  const allDependencies = scanResults.flatMap(
    (result) => result.dependencies
  );
  const vulnerabilityScan = await scanDependencies(allDependencies);
return {
  success: true,

  repository: {
    id: repository.id,
    name: repository.name,
    fullName: repository.full_name,
    url: repository.html_url,
    defaultBranch,
  },

  scannedAt: new Date().toISOString(),

  detection: {
    languages: detection.languages,
    frameworks: detection.frameworks,
    packageManagers: detection.packageManagers,
    supportedExtractors: ["npm", "pip", "poetry"],
  },

  summary: {
    totalDependencies: allDependencies.length,
    totalProjects: scanResults.length,
    totalErrors: scanResults.reduce(
      (total, result) => total + result.errors.length,
      0
    ),
    vulnerabilities: vulnerabilityScan.summary,
  },

  projects: scanResults,
  dependencies: allDependencies,

  vulnerabilityScan,
}
;}
