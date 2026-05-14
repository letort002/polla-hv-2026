import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { groups } from "@/lib/groups"
import { TEAM_NAME_MAP } from "@/lib/teamNameMap"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

async function runSync() {
  const apiToken = process.env.FOOTBALL_API_TOKEN
  if (!apiToken) throw new Error("FOOTBALL_API_TOKEN no configurado")

  const res = await fetch(
    "https://api.football-data.org/v4/competitions/WC/matches?stage=GROUP_STAGE&status=FINISHED",
    { headers: { "X-Auth-Token": apiToken }, cache: "no-store" }
  )

  if (!res.ok) throw new Error(`API error ${res.status}`)

  const data = await res.json()
  const matches = (data.matches ?? []) as Record<string, unknown>[]

  let synced = 0, skipped = 0

  for (const match of matches) {
    if (match.status !== "FINISHED") { skipped++; continue }
    const score = match.score as Record<string, Record<string, number | null>>
    const homeScore = score?.fullTime?.home
    const awayScore = score?.fullTime?.away
    if (homeScore == null || awayScore == null) { skipped++; continue }

    const groupRaw = (match.group as string | undefined) ?? ""
    const groupCode = groupRaw.replace("GROUP_", "").trim()
    if (!groupCode || groupCode.length !== 1) { skipped++; continue }

    const home = match.homeTeam as { name: string }
    const away = match.awayTeam as { name: string }
    const ourHome = TEAM_NAME_MAP[home.name]
    const ourAway = TEAM_NAME_MAP[away.name]
    if (!ourHome || !ourAway) { skipped++; continue }

    const groupTeams = groups.find(g => g.id === groupCode)?.teams ?? []
    const idx1 = groupTeams.indexOf(ourHome)
    const idx2 = groupTeams.indexOf(ourAway)

    const team1 = idx1 <= idx2 ? ourHome : ourAway
    const team2 = idx1 <= idx2 ? ourAway : ourHome
    const score1 = idx1 <= idx2 ? homeScore : awayScore
    const score2 = idx1 <= idx2 ? awayScore : homeScore

    const { error } = await supabase.from("match_results").upsert(
      { group_id: groupCode, team1, team2, score1, score2 },
      { onConflict: "group_id,team1,team2" }
    )
    if (error) skipped++; else synced++
  }

  return { synced, skipped, total: matches.length }
}

export async function GET(req: NextRequest) {
  try { return NextResponse.json({ ok: true, ...(await runSync()) }) }
  catch (err) { return NextResponse.json({ ok: false, error: String(err) }, { status: 500 }) }
}

export async function POST() {
  try { return NextResponse.json({ ok: true, ...(await runSync()) }) }
  catch (err) { return NextResponse.json({ ok: false, error: String(err) }, { status: 500 }) }
}
