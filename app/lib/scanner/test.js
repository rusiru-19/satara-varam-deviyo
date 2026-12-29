
import { detectRepositoryEcosystem } from "./detector.js";

const files = [
  "package.json",
  "package-lock.json",
  "next.config.js",
  "src/app/page.jsx",
  "src/components/Navbar.jsx",
  "requirements.txt",
  "poetry.lock",
  "backend/manage.py",
  "backend/app.py",
  "backend/pyproject.toml",
];

const result = detectRepositoryEcosystem(files);

console.log(JSON.stringify(result, null, 2));
