
import { NextResponse } from "next/server";
import {githubApp} from "../../../lib/github/app.js";


export async function GET() {
    try{
        const {data} = await githubApp.octokit.request( "GET /app/installations", { per_page: 100 });

        return NextResponse.json(
           { status: 200,
            data: data.map(installation => ({
                id: installation.id,
                account: installation.account.login,
                accountType: installation.target_type,
                repositorySelection: installation.repository_selection,
                createdAt: installation.created_at,}))
           }

        )
    }catch(error){
        return NextResponse.json({error: "Failed to fetch GitHub App installations"}, {status: 500})
    }
}