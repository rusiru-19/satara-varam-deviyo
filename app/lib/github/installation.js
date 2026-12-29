
import "server-only";
import { githubApp } from "./app";

export async function getInstallationClient(installationId) {
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    throw new Error("Invalid installation ID");
  }

  return githubApp.getInstallationOctokit(installationId);
}
