import 'dotenv/config';
import { App, Octokit } from "octokit"


const privkey = process.env.GITHUB_PRIVATE_KEY.replace(/\\n/g, '\n');
const appId = process.env.GITHUB_APP_ID;


if(!privkey) throw new Error('Missing PRIVATE_KEY environment variable');
if(!appId) throw new Error('Missing GITHUB_APP_ID environment variable');


export const githubApp = new App({
  appId: Number(appId),
  privateKey: privkey,
  Octokit: Octokit
});

