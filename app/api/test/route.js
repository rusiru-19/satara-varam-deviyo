import { NextResponse } from "next/server";
import {githubApp} from "../../lib/github/app.js";


export async function GET() {
    try{
        const { data } = await githubApp.octokit.request("GET /app");
        return NextResponse.json(data);
    }catch{
        return NextResponse.json({error: "Failed to fetch GitHub App details"}, {status: 500})
    }
}