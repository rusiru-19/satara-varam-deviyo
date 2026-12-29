
const FILE_RULES = {
  npm: ["package-lock.json", "npm-shrinkwrap.json"],
  yarn: ["yarn.lock"],
  pnpm: ["pnpm-lock.yaml"],
  bun: ["bun.lock", "bun.lockb"],

  poetry: ["poetry.lock"],
  pipenv: ["Pipfile.lock"],
  uv: ["uv.lock"],

  composer: ["composer.lock"],
  cargo: ["Cargo.lock"],
  go: ["go.sum"],
  bundler: ["Gemfile.lock"],

  maven: ["pom.xml"],
  gradle: ["build.gradle", "build.gradle.kts"],
  dotnet: [".csproj", ".fsproj", ".vbproj", "packages.lock.json"],

  hex: ["mix.lock"],
  pub: ["pubspec.lock"],
};

const LANGUAGE_RULES = {
  JavaScript: [".js", ".jsx", ".mjs", ".cjs"],
  TypeScript: [".ts", ".tsx", ".mts", ".cts"],
  Python: [".py", ".pyi"],
  Java: [".java"],
  Kotlin: [".kt", ".kts"],
  Go: [".go"],
  Rust: [".rs"],
  PHP: [".php"],
  Ruby: [".rb"],
  "C#": [".cs"],
  "C++": [".cpp", ".cc", ".cxx", ".hpp"],
  C: [".c", ".h"],
  Swift: [".swift"],
  Dart: [".dart"],
  Elixir: [".ex", ".exs"],
  Scala: [".scala", ".sc"],
};

const FRAMEWORK_FILES = {
  nextjs: ["next.config.js", "next.config.mjs", "next.config.ts"],
  vite: ["vite.config.js", "vite.config.ts", "vite.config.mjs"],
  angular: ["angular.json"],
  django: ["manage.py"],
  laravel: ["artisan"],
  nestjs: ["nest-cli.json"],
};

function getFileName(path) {
  return path.split("/").pop().toLowerCase();
}

function getExtension(path) {
  const filename = getFileName(path);
  const index = filename.lastIndexOf(".");

  return index > 0 ? filename.slice(index) : "";
}

function matchesFileRule(filename, rule) {
  return rule.startsWith(".")
    ? filename.endsWith(rule)
    : filename === rule;
}

export function detectRepositoryEcosystem(filePaths = []) {
  const files = filePaths.map((path) => ({
    path,
    name: getFileName(path),
    extension: getExtension(path),
  }));

  const languages = new Set();
  const packageManagers = new Set();
  const frameworks = new Set();
  const dependencyFiles = [];

  for (const file of files) {
    // Detect programming languages.
    for (const [language, extensions] of Object.entries(LANGUAGE_RULES)) {
      if (extensions.includes(file.extension)) {
        languages.add(language);
      }
    }

    // Detect package managers and their lockfiles.
    for (const [manager, rules] of Object.entries(FILE_RULES)) {
      if (rules.some((rule) => matchesFileRule(file.name, rule))) {
        packageManagers.add(manager);
        dependencyFiles.push({
          path: file.path,
          packageManager: manager,
        });
      }
    }

    // Detect frameworks using configuration files.
    for (const [framework, rules] of Object.entries(FRAMEWORK_FILES)) {
      if (rules.includes(file.name)) {
        frameworks.add(framework);
      }
    }
  }

  return {
    languages: [...languages],
    packageManagers: [...packageManagers],
    frameworks: [...frameworks],
    dependencyFiles,
    isSupported: dependencyFiles.length > 0,
  };
}
