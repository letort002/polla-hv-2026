"use client"
import { useEffect, useState } from "react"
import { groups } from "@/lib/groups"
import { roundOf32 } from "@/lib/matches"
import { supabase } from "@/lib/supabase"

const TABS_LIBRE   = ["Grupos", "Especiales", "Ronda 32", "Octavos", "Cuartos", "Semis", "Final", "Ranking", "Admin"]
const TABS_CERRADA = ["Grupos", "Predicciones", "Ranking", "Admin"]

type GroupPredictions = Record<string, string[]>
type PredictionsData = {
  company: string; groups: GroupPredictions
  round32Winners: Record<number, string>; round16Winners: Record<number, string>
  quarterWinners: Record<number, string>; semiWinners: Record<number, string>
  thirdPlaceWinner: string; finalWinner: string
}
type SavedPrediction = {
  id: number; username: string; champion: string; mvp: string
  goalkeeper: string; scorer: string; predictions: PredictionsData | null
  pagado: boolean; created_at: string
}
type GroupResult  = { first: string; second: string }
type MatchResult  = { id: number; group_id: string; team1: string; team2: string; score1: number; score2: number }
type StandingRow  = { team: string; p: number; w: number; d: number; l: number; gf: number; ga: number; gd: number; pts: number }

export default function Home() {
  const [registered,   setRegistered]   = useState(false)
  const [showIntro,    setShowIntro]     = useState(true)
  const [activeTab,    setActiveTab]     = useState("Grupos")
  const [groupsView,   setGroupsView]   = useState<"predicciones"|"clasificacion">("predicciones")
  const [pollaCerrada,  setPollaCerrada]  = useState(false)
  const [expandedUser,  setExpandedUser]  = useState<number | null>(null)

  const [username, setUsername] = useState("")
  const [company,  setCompany]  = useState("")

  const [predictions,      setPredictions]      = useState<Record<string, string[]>>({})
  const [round32Winners,   setRound32Winners]   = useState<Record<number, string>>({})
  const [round16Winners,   setRound16Winners]   = useState<Record<number, string>>({})
  const [quarterWinners,   setQuarterWinners]   = useState<Record<number, string>>({})
  const [semiWinners,      setSemiWinners]      = useState<Record<number, string>>({})
  const [finalWinner,      setFinalWinner]      = useState("")
  const [thirdPlaceWinner, setThirdPlaceWinner] = useState("")
  const [mvp,              setMvp]              = useState("")
  const [bestGoalkeeper,   setBestGoalkeeper]   = useState("")
  const [topScorer,        setTopScorer]        = useState("")

  const [savedPredictions, setSavedPredictions] = useState<SavedPrediction[]>([])
  const [matchResults,     setMatchResults]     = useState<MatchResult[]>([])
  const [adminScores,      setAdminScores]      = useState<Record<string, { score1: string; score2: string }>>({})

  const [adminPassword,    setAdminPassword]    = useState("")
  const [adminUnlocked,    setAdminUnlocked]    = useState(false)

  const [realChampion,     setRealChampion]     = useState("")
  const [realMvp,          setRealMvp]          = useState("")
  const [realGoalkeeper,   setRealGoalkeeper]   = useState("")
  const [realScorer,       setRealScorer]       = useState("")
  const [realGroupResults, setRealGroupResults] = useState<Record<string, GroupResult>>({})

  // ── Carga ─────────────────────────────────────────────────────────────────
  const loadPredictions = async () => {
    const { data } = await supabase.from("predictions")
      .select("id,username,champion,mvp,goalkeeper,scorer,predictions,pagado,created_at")
      .order("created_at", { ascending: false })
    setSavedPredictions(data || [])
  }

  const loadResults = async () => {
    const { data } = await supabase.from("results").select("real_results")
      .order("created_at", { ascending: false }).limit(1).maybeSingle()
    if (data?.real_results) {
      const r = data.real_results as { champion?: string; mvp?: string; goalkeeper?: string; scorer?: string; group_results?: Record<string, GroupResult> }
      setRealChampion(r.champion || ""); setRealMvp(r.mvp || "")
      setRealGoalkeeper(r.goalkeeper || ""); setRealScorer(r.scorer || "")
      if (r.group_results) setRealGroupResults(r.group_results)
    }
  }

  const loadMatchResults = async () => {
    const { data } = await supabase.from("match_results").select("*")
    setMatchResults(data || [])
  }

  const checkPollaCerrada = async (user: string) => {
    const { data } = await supabase.from("predictions").select("id").eq("username", user).maybeSingle()
    if (data) { setPollaCerrada(true); setGroupsView("clasificacion"); setActiveTab("Ranking") }
  }

  useEffect(() => {
    const u = localStorage.getItem("polla_username")
    const c = localStorage.getItem("polla_company")
    if (u && c) { setUsername(u); setCompany(c); setRegistered(true); setShowIntro(false); checkPollaCerrada(u) }
    loadPredictions(); loadResults(); loadMatchResults()
  }, [])

  // ── Partidos y posiciones ─────────────────────────────────────────────────
  const generateGroupMatches = (groupId: string) => {
    const teams = groups.find(g => g.id === groupId)?.teams || []
    const m: { team1: string; team2: string }[] = []
    for (let i = 0; i < teams.length; i++)
      for (let j = i + 1; j < teams.length; j++)
        m.push({ team1: teams[i], team2: teams[j] })
    return m
  }

  const getMatchResult = (gid: string, t1: string, t2: string) =>
    matchResults.find(m => m.group_id === gid && m.team1 === t1 && m.team2 === t2)

  const calculateStandings = (groupId: string): StandingRow[] => {
    const teams  = groups.find(g => g.id === groupId)?.teams || []
    const played = matchResults.filter(m => m.group_id === groupId)
    const rows: Record<string, StandingRow> = {}
    teams.forEach(t => { rows[t] = { team: t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0 } })
    played.forEach(({ team1, team2, score1, score2 }) => {
      if (!rows[team1] || !rows[team2]) return
      rows[team1].p++; rows[team2].p++
      rows[team1].gf += score1; rows[team1].ga += score2
      rows[team2].gf += score2; rows[team2].ga += score1
      if (score1 > score2)      { rows[team1].w++; rows[team1].pts += 3; rows[team2].l++ }
      else if (score1 < score2) { rows[team2].w++; rows[team2].pts += 3; rows[team1].l++ }
      else                      { rows[team1].d++; rows[team1].pts++; rows[team2].d++; rows[team2].pts++ }
    })
    return Object.values(rows).map(r => ({ ...r, gd: r.gf - r.ga }))
      .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf)
  }

  const saveMatchResult = async (groupId: string, team1: string, team2: string) => {
    const key   = `${groupId}_${team1}_${team2}`
    const draft = adminScores[key]
    if (!draft || draft.score1 === "" || draft.score2 === "") return
    const { error } = await supabase.from("match_results").upsert(
      { group_id: groupId, team1, team2, score1: parseInt(draft.score1), score2: parseInt(draft.score2) },
      { onConflict: "group_id,team1,team2" }
    )
    if (!error) { await loadMatchResults(); setAdminScores(p => { const n = { ...p }; delete n[key]; return n }) }
    else alert("Error guardando resultado")
  }

  const deleteMatchResult = async (groupId: string, team1: string, team2: string) => {
    if (!confirm(`¿Eliminar resultado de ${team1} vs ${team2}?`)) return
    await supabase.from("match_results").delete().eq("group_id", groupId).eq("team1", team1).eq("team2", team2)
    await loadMatchResults()
  }

  // ── Sesión ────────────────────────────────────────────────────────────────
  const startPrediction = () => {
    if (!username.trim() || !company.trim()) { alert("Completa tu nombre y empresa/área"); return }
    localStorage.setItem("polla_username", username.trim()); localStorage.setItem("polla_company", company.trim())
    setRegistered(true)
  }

  const cerrarSesion = () => {
    localStorage.removeItem("polla_username"); localStorage.removeItem("polla_company")
    setUsername(""); setCompany(""); setRegistered(false); setShowIntro(true); setPollaCerrada(false)
  }

  // ── Guardar predicción ────────────────────────────────────────────────────
  const savePrediction = async () => {
    if (!username || !company || !finalWinner) { alert("Completa tus datos y elige un campeón en la pestaña Final"); return }
    const { data: ex } = await supabase.from("predictions").select("id").eq("username", username).maybeSingle()
    const payload = {
      predictions: { company, groups: predictions, round32Winners, round16Winners, quarterWinners, semiWinners, thirdPlaceWinner, finalWinner },
      mvp, goalkeeper: bestGoalkeeper, scorer: topScorer, champion: finalWinner,
    }
    if (ex) { alert("Ya tienes una prediccion guardada. No se puede modificar."); return }
    let error
    ;({ error } = await supabase.from("predictions").insert({ username, ...payload, pagado: false }))
    if (error) { console.error(error); alert("Error guardando predicción"); return }
    setPollaCerrada(true); setGroupsView("clasificacion")
    alert("Prediccion guardada - tu polla esta cerrada!")
    loadPredictions(); setActiveTab("Ranking")
  }

  const handleSelect = (groupId: string, team: string) => {
    const current = predictions[groupId] || []
    if (current.includes(team)) { setPredictions({ ...predictions, [groupId]: current.filter(t => t !== team) }); return }
    const thirds = Object.values(predictions).filter(t => t.length >= 3).length
    if (current.length === 2 && thirds >= 8) return
    if (current.length >= 3) return
    setPredictions({ ...predictions, [groupId]: [...current, team] })
  }

  const getTeamBySlot = (slot: string) => predictions[slot[1]]?.[Number(slot[0]) - 1] || slot
  const totalGroupsComplete = Object.values(predictions).filter(t => t.length >= 2).length

  // ── Admin ─────────────────────────────────────────────────────────────────
  const unlockAdmin = async () => {
    try {
      const res = await fetch("/api/verify-admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: adminPassword }) })
      if (res.ok) setAdminUnlocked(true)
      else { alert("Clave incorrecta"); setAdminPassword("") }
    } catch { alert("Error de conexión") }
  }

  const saveRealResults = async () => {
    const payload = { champion: realChampion, mvp: realMvp, goalkeeper: realGoalkeeper, scorer: realScorer, group_results: realGroupResults }
    const { data: ex } = await supabase.from("results").select("id").limit(1).maybeSingle()
    let error
    if (ex) { ;({ error } = await supabase.from("results").update({ real_results: payload }).eq("id", ex.id)) }
    else    { ;({ error } = await supabase.from("results").insert({ real_results: payload })) }
    if (error) { alert("Error guardando"); return }
    alert("Guardado ✅"); loadPredictions()
  }

  const togglePagado = async (id: number, current: boolean) => {
    const { error } = await supabase.from("predictions").update({ pagado: !current }).eq("id", id)
    if (!error) setSavedPredictions(p => p.map(x => x.id === id ? { ...x, pagado: !current } : x))
  }

  // ── Puntos ────────────────────────────────────────────────────────────────
  const calculatePoints = (item: SavedPrediction) => {
    let pts = 0
    if (realChampion   && item.champion   === realChampion)   pts += 12
    if (realMvp        && item.mvp        === realMvp)        pts += 10
    if (realGoalkeeper && item.goalkeeper === realGoalkeeper) pts += 8
    if (realScorer     && item.scorer     === realScorer)     pts += 8
    if (item.predictions?.groups && Object.keys(realGroupResults).length > 0)
      Object.entries(realGroupResults).forEach(([gid, r]) => {
        const p = item.predictions?.groups[gid] || []
        if (r.first  && p[0] === r.first)  pts += 3
        if (r.second && p[1] === r.second) pts += 2
      })
    return pts
  }

  // ── Llaves ────────────────────────────────────────────────────────────────
  const round16Matches  = Array.from({ length: 8 }, (_, i) => [round32Winners[i*2], round32Winners[i*2+1]])
  const quarterMatches  = Array.from({ length: 4 }, (_, i) => [round16Winners[i*2], round16Winners[i*2+1]])
  const semiMatches     = [[quarterWinners[0], quarterWinners[1]], [quarterWinners[2], quarterWinners[3]]]
  const finalMatch      = [semiWinners[0], semiWinners[1]]
  const thirdPlaceMatch = [semiMatches[0].find(t => t && t !== semiWinners[0]), semiMatches[1].find(t => t && t !== semiWinners[1])]
  const rankedPredictions = [...savedPredictions].sort((a, b) => calculatePoints(b) - calculatePoints(a))

  const abbr = (t: string) => t === "Estados Unidos" ? "USA" : t === "Corea del Sur" ? "KOR" : t === "Costa de Marfil" ? "CIV" : t === "Países Bajos" ? "NED" : t === "Arabia Saudita" ? "KSA" : t === "Bosnia y Herz." ? "BIH" : t === "Nueva Zelanda" ? "NZL" : t === "Cabo Verde" ? "CPV" : t === "RD Congo" ? "COD" : t === "Uzbekistán" ? "UZB" : t.slice(0, 3).toUpperCase()

  const renderMatch = (title: string, tA: string, tB: string, winner: string|undefined, onSelect: (t: string) => void, color = "bg-purple-600") => (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
      <p className="text-zinc-500 font-bold mb-3">{title}</p>
      <div className="space-y-2">
        {[tA, tB].map((team, i) => (
          <button key={`${title}-${team}-${i}`} onClick={() => onSelect(team)}
            className={`w-full text-left rounded-xl p-3 font-bold transition text-sm ${winner === team ? color : "bg-zinc-800 hover:bg-black/40 border border-white/10"}`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-zinc-700 flex items-center justify-center text-sm font-black">{abbr(team)}</div>
              <span className="font-bold">{team}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  )

  const currentTabs = pollaCerrada ? TABS_CERRADA : TABS_LIBRE

  // ─── PANTALLAS ────────────────────────────────────────────────────────────
  if (showIntro) return (
    <main className="min-h-screen relative overflow-hidden text-white flex items-center justify-center px-6">
      <div className="absolute inset-0"><img src="/fondo-estadio.jpg" alt="" className="w-full h-full object-cover opacity-70" /></div>
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative z-10 text-center max-w-3xl">
        <div className="flex justify-center items-center gap-8 mb-8">
          <img src="/logo-mundial.jpg" alt="" className="w-32 h-32 object-contain" />
          <img src="/hoja-verde-logo.jpg" alt="" className="w-28 h-28 rounded-full object-cover bg-white" />
        </div>
        <h1 className="text-5xl md:text-7xl font-black tracking-tight">POLLA MUNDIALISTA HV 2026</h1>
        <p className="text-zinc-300 mt-5 text-xl">Predice, compite y demuestra quién sabe más de fútbol.</p>
        <button onClick={() => setShowIntro(false)} className="mt-10 bg-white text-black px-10 py-4 rounded-2xl font-black text-lg hover:scale-105 transition">
          Entrar a la polla
        </button>
      </div>
    </main>
  )

  if (!registered) return (
    <main className="min-h-screen relative overflow-hidden text-white flex items-center justify-center px-6">
      <div className="absolute inset-0"><img src="/fondo-estadio.jpg" alt="" className="w-full h-full object-cover opacity-70" /></div>
      <div className="absolute inset-0 bg-black/55" />
      <div className="relative z-10 w-full max-w-xl bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 shadow-2xl">
        <div className="flex items-center justify-center gap-6 mb-8">
          <img src="/logo-mundial.jpg" alt="" className="w-24 h-24 object-contain" />
          <img src="/hoja-verde-logo.jpg" alt="" className="w-24 h-24 rounded-full object-cover bg-white" />
        </div>
        <h1 className="text-4xl font-black text-center">Registro de participante</h1>
        <p className="text-zinc-300 text-center mt-3 mb-8">Ingresa tus datos para empezar tu predicción mundialista.</p>
        <div className="space-y-4">
          <input value={username} onChange={e => setUsername(e.target.value)} placeholder="Nombre completo"
            className="w-full rounded-xl bg-black/40 border border-white/20 px-4 py-3 outline-none focus:border-white" />
          <input value={company} onChange={e => setCompany(e.target.value)} placeholder="Empresa (ej: HV, FM, JG, CM)"
            className="w-full rounded-xl bg-black/40 border border-white/20 px-4 py-3 outline-none focus:border-white" />
          <button onClick={startPrediction} className="w-full bg-white text-black px-6 py-4 rounded-xl font-black hover:scale-105 transition">
            Empezar predicción
          </button>
        </div>
      </div>
    </main>
  )

  return (
    <main className="min-h-screen text-white relative overflow-hidden">
      <div className="absolute inset-0"><img src="/fondo-estadio.jpg" alt="" className="w-full h-full object-cover opacity-70" /></div>
      <div className="absolute inset-0 bg-black/40" />
      <div className="relative z-10 max-w-7xl mx-auto px-6 py-10">

        {/* Header */}
        <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
          <div className="flex items-center gap-6">
            <img src="/logo-mundial.jpg" alt="" className="w-20 h-20 object-contain" />
            <img src="/hoja-verde-logo.jpg" alt="" className="w-16 h-16 rounded-full object-cover" />
          </div>
          <div className="text-right">
            <p className="text-zinc-400 text-sm">Participante</p>
            <p className="font-black text-lg">{username}</p>
            <p className="text-zinc-400 text-sm">{company}</p>
            <button onClick={cerrarSesion} className="text-xs text-zinc-500 hover:text-zinc-300 mt-1 underline">Cambiar usuario</button>
          </div>
        </div>

        <h1 className="text-5xl font-black tracking-tight">POLLA MUNDIALISTA HV 2026</h1>

        {pollaCerrada && (
          <div className="mt-6 bg-green-600/20 border border-green-500/40 rounded-2xl px-6 py-4 flex items-center gap-3">
            <span className="text-2xl">🔒</span>
            <div>
              <p className="font-black text-green-400">Tu polla esta cerrada</p>
              <p className="text-zinc-400 text-sm">Ya no puedes modificar tus predicciones.</p>
            </div>
          </div>
        )}

        <div className="mt-6 flex gap-3 overflow-x-auto pb-3">
          {(pollaCerrada ? TABS_CERRADA : TABS_LIBRE).map(tab => (
            <button key={tab} onClick={() => { setActiveTab(tab); if (tab === "Ranking") loadPredictions() }}
              className={`whitespace-nowrap px-5 py-3 rounded-xl font-bold transition ${activeTab === tab ? "bg-white text-black" : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800"}`}>
              {tab}
            </button>
          ))}
        </div>

        {/* ── GRUPOS ─────────────────────────────────────────────────────── */}
        {activeTab === "Grupos" && (
          <div className="mt-10">
            <div className="flex gap-3 mb-6">
              <button onClick={() => setGroupsView("predicciones")}
                className={`px-5 py-2 rounded-xl font-bold transition ${groupsView === "predicciones" ? "bg-white text-black" : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800"}`}>
                ✏️ Mis predicciones
              </button>
              <button onClick={() => setGroupsView("clasificacion")}
                className={`px-5 py-2 rounded-xl font-bold transition flex items-center gap-2 ${groupsView === "clasificacion" ? "bg-white text-black" : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800"}`}>
                📊 Clasificación actual
                {matchResults.length > 0 && <span className="bg-green-500 text-white text-xs font-black px-2 py-0.5 rounded-full">{matchResults.length}</span>}
              </button>
            </div>

            {groupsView === "predicciones" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {groups.map(group => {
                  const selected = predictions[group.id] || []
                  return (
                    <div key={group.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
                      <h2 className="text-2xl font-bold mb-4">Grupo {group.id}</h2>
                      <div className="space-y-3">
                        {group.teams.map(team => {
                          const pos = selected.indexOf(team)
                          return (
                            <button key={`${group.id}-${team}`} onClick={() => handleSelect(group.id, team)}
                              className={`w-full text-left rounded-xl px-4 py-3 transition ${pos === 0 ? "bg-green-600" : pos === 1 ? "bg-blue-600" : pos === 2 ? "bg-yellow-500 text-black" : "bg-zinc-800 hover:bg-zinc-700"}`}>
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                  <div className="w-10 h-10 rounded-lg bg-zinc-700 flex items-center justify-center text-sm font-black">{abbr(team)}</div>
                                  <span className="font-bold">{team}</span>
                                </div>
                                {pos !== -1 && <span className="font-bold">{pos + 1}°</span>}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {groupsView === "clasificacion" && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {groups.map(group => {
                  const standings     = calculateStandings(group.id)
                  const playedMatches = matchResults.filter(m => m.group_id === group.id)
                  return (
                    <div key={group.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
                      <div className="bg-zinc-800 px-5 py-3 flex items-center justify-between">
                        <h3 className="font-black text-lg">Grupo {group.id}</h3>
                        <span className="text-zinc-500 text-xs">{playedMatches.length}/6 partidos</span>
                      </div>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                            <th className="text-left px-3 py-2">#</th>
                            <th className="text-left px-2 py-2">Equipo</th>
                            <th className="text-center px-1 py-2">J</th>
                            <th className="text-center px-1 py-2">G</th>
                            <th className="text-center px-1 py-2">E</th>
                            <th className="text-center px-1 py-2">P</th>
                            <th className="text-center px-1 py-2">DG</th>
                            <th className="text-center px-2 py-2 text-white font-bold">Pts</th>
                          </tr>
                        </thead>
                        <tbody>
                          {standings.map((row, idx) => (
                            <tr key={row.team} className={`border-b border-zinc-800/50 ${idx < 2 ? "text-green-400" : idx === 2 ? "text-yellow-400" : "text-zinc-500"}`}>
                              <td className="px-3 py-2 text-zinc-600 text-xs font-bold">{idx + 1}</td>
                              <td className="px-2 py-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs bg-zinc-700 px-1 rounded font-black">{abbr(row.team)}</span>
                                  <span className="font-bold text-xs truncate max-w-[72px]">{row.team}</span>
                                </div>
                              </td>
                              <td className="text-center px-1 py-2 text-xs">{row.p}</td>
                              <td className="text-center px-1 py-2 text-xs">{row.w}</td>
                              <td className="text-center px-1 py-2 text-xs">{row.d}</td>
                              <td className="text-center px-1 py-2 text-xs">{row.l}</td>
                              <td className="text-center px-1 py-2 text-xs">{row.gd > 0 ? "+" : ""}{row.gd}</td>
                              <td className="text-center px-2 py-2 font-black text-white">{row.pts}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {playedMatches.length > 0 && (
                        <div className="px-4 py-3 border-t border-zinc-800 bg-zinc-950/50">
                          <p className="text-zinc-600 text-xs font-bold mb-2">RESULTADOS</p>
                          <div className="space-y-1.5">
                            {playedMatches.map(m => (
                              <div key={m.id} className="flex items-center text-xs text-zinc-400 gap-1">
                                <span className="flex-1 text-right truncate">{m.team1}</span>
                                <span className="font-black text-white bg-zinc-800 px-2 py-0.5 rounded shrink-0">{m.score1}–{m.score2}</span>
                                <span className="flex-1 truncate">{m.team2}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {playedMatches.length === 0 && (
                        <div className="px-4 py-4 text-center text-zinc-600 text-xs">Sin partidos jugados aún</div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ── ESPECIALES ─────────────────────────────────────────────────── */}
        {activeTab === "Especiales" && (
          <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
            <h2 className="text-4xl font-black mb-2">Predicciones especiales</h2>
            <p className="text-zinc-400 mb-8">MVP, goleador y mejor arquero.</p>
            <div className="grid md:grid-cols-3 gap-6">
              <input value={mvp} onChange={e => setMvp(e.target.value)} placeholder="MVP del Mundial" className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
              <input value={bestGoalkeeper} onChange={e => setBestGoalkeeper(e.target.value)} placeholder="Mejor arquero" className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
              <input value={topScorer} onChange={e => setTopScorer(e.target.value)} placeholder="Goleador" className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
            </div>
          </div>
        )}

        {/* ── RONDA 32 ───────────────────────────────────────────────────── */}
        {activeTab === "Ronda 32" && (
          <div className="mt-10">
            {totalGroupsComplete < 12 && (
              <div className="mb-6 bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 text-yellow-400 text-sm">
                ⚠️ Tienes <strong>{12 - totalGroupsComplete} grupos sin completar</strong>. Llena tus predicciones en la pestaña Grupos primero.
              </div>
            )}
            <div className="grid md:grid-cols-2 gap-6">
              {roundOf32.map((match, i) => (
                <div key={`r32-${i}`}>{renderMatch(`Partido ${i+1}`, getTeamBySlot(match[0]), getTeamBySlot(match[1]), round32Winners[i], t => setRound32Winners({ ...round32Winners, [i]: t }), "bg-purple-600")}</div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "Octavos" && (
          <div className="mt-10 grid md:grid-cols-2 gap-6">
            {round16Matches.map((m, i) => <div key={`o-${i}`}>{renderMatch(`Octavo ${i+1}`, m[0]||`Ganador P${i*2+1}`, m[1]||`Ganador P${i*2+2}`, round16Winners[i], t => setRound16Winners({ ...round16Winners, [i]: t }), "bg-pink-600")}</div>)}
          </div>
        )}

        {activeTab === "Cuartos" && (
          <div className="mt-10 grid md:grid-cols-2 gap-6">
            {quarterMatches.map((m, i) => <div key={`c-${i}`}>{renderMatch(`Cuarto ${i+1}`, m[0]||`Ganador O${i*2+1}`, m[1]||`Ganador O${i*2+2}`, quarterWinners[i], t => setQuarterWinners({ ...quarterWinners, [i]: t }), "bg-orange-600")}</div>)}
          </div>
        )}

        {activeTab === "Semis" && (
          <div className="mt-10 grid md:grid-cols-2 gap-6">
            {semiMatches.map((m, i) => <div key={`s-${i}`}>{renderMatch(`Semifinal ${i+1}`, m[0]||`Ganador C${i*2+1}`, m[1]||`Ganador C${i*2+2}`, semiWinners[i], t => setSemiWinners({ ...semiWinners, [i]: t }), "bg-red-600")}</div>)}
          </div>
        )}

        {activeTab === "Final" && (
          <div className="mt-10">
            <div className="grid md:grid-cols-2 gap-6">
              <div>{renderMatch("Tercer puesto", thirdPlaceMatch[0]||"Perdedor SF1", thirdPlaceMatch[1]||"Perdedor SF2", thirdPlaceWinner, setThirdPlaceWinner, "bg-cyan-600")}</div>
              <div>{renderMatch("Final", finalMatch[0]||"Ganador SF1", finalMatch[1]||"Ganador SF2", finalWinner, setFinalWinner, "bg-emerald-600")}</div>
            </div>
            <div className="mt-10 flex justify-center">
              <button onClick={savePrediction} className="bg-white text-black px-8 py-4 rounded-2xl font-black text-lg hover:scale-105 transition">Guardar predicción final 🔥</button>
            </div>
          </div>
        )}

        {/* PREDICCIONES DE TODOS */}
        {activeTab === "Predicciones" && (
          <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
            <h2 className="text-4xl font-black mb-2">Predicciones</h2>
            <p className="text-zinc-400 mb-8 text-sm">Las predicciones de todos los participantes.</p>
            <div className="space-y-4">
              {savedPredictions.map((item) => (
                <div key={item.id} className={"bg-zinc-800 rounded-2xl overflow-hidden" + (item.username === username ? " ring-2 ring-white/30" : "")}>
                  <button onClick={() => setExpandedUser(expandedUser === item.id ? null : item.id)}
                    className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-zinc-700/50 transition">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-zinc-700 rounded-xl flex items-center justify-center font-black text-sm">{item.username.slice(0,2).toUpperCase()}</div>
                      <div>
                        <p className="font-black">{item.username} {item.username === username && <span className="text-xs text-zinc-400">(tu)</span>}</p>
                        <p className="text-zinc-400 text-sm">Campeon: <span className="text-white font-bold">{item.champion || "-"}</span></p>
                      </div>
                    </div>
                    <span className="text-zinc-500 text-lg">{expandedUser === item.id ? "▲" : "▼"}</span>
                  </button>
                  {expandedUser === item.id && (
                    <div className="px-6 pb-6 border-t border-zinc-700">
                      <div className="grid grid-cols-3 gap-3 mt-4 mb-3">
                        <div className="bg-zinc-700 rounded-xl p-3 text-center"><p className="text-zinc-400 text-xs font-bold mb-1">MVP</p><p className="text-sm font-bold">{item.mvp || "-"}</p></div>
                        <div className="bg-zinc-700 rounded-xl p-3 text-center"><p className="text-zinc-400 text-xs font-bold mb-1">ARQUERO</p><p className="text-sm font-bold">{item.goalkeeper || "-"}</p></div>
                        <div className="bg-zinc-700 rounded-xl p-3 text-center"><p className="text-zinc-400 text-xs font-bold mb-1">GOLEADOR</p><p className="text-sm font-bold">{item.scorer || "-"}</p></div>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {groups.map(group => {
                          const preds = item.predictions?.groups[group.id] || []
                          return (
                            <div key={group.id} className="bg-zinc-900 rounded-xl p-3">
                              <p className="text-zinc-500 text-xs font-bold mb-2">GRUPO {group.id}</p>
                              <p className="text-sm"><span className="text-yellow-400 font-bold">1 </span>{preds[0] || "-"}</p>
                              <p className="text-sm"><span className="text-zinc-400 font-bold">2 </span>{preds[1] || "-"}</p>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {savedPredictions.length === 0 && <p className="text-zinc-400">Nadie ha llenado la polla aun.</p>}
            </div>
          </div>
        )}

        {/* ── RANKING ────────────────────────────────────────────────────── */}
        {activeTab === "Ranking" && (
          <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
            <h2 className="text-4xl font-black mb-2">Ranking</h2>
            <p className="text-zinc-400 mb-8 text-sm">1° grupo: 3pts · 2° grupo: 2pts · Campeón: 12pts · MVP: 10pts · Arquero: 8pts · Goleador: 8pts</p>
            <div className="space-y-4">
              {rankedPredictions.map((item, i) => (
                <div key={item.id} className={`bg-zinc-800 rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${item.username === username ? "ring-2 ring-white/30" : ""}`}>
                  <div>
                    <p className="text-zinc-400 font-bold">#{i + 1}</p>
                    <h3 className="text-2xl font-black flex items-center gap-3">
                      {item.username}
                      <span className={`text-xs font-bold px-2 py-1 rounded-full ${item.pagado ? "bg-green-600 text-white" : "bg-zinc-700 text-zinc-400"}`}>{item.pagado ? "✓ Pagó" : "Pendiente"}</span>
                    </h3>
                    <p className="text-zinc-400">{item.predictions?.company}</p>
                    <p className="text-zinc-400">Campeón: <span className="text-white">{item.champion}</span></p>
                  </div>
                  <div className="text-sm text-zinc-300">
                    <p>MVP: {item.mvp || "–"}</p><p>Arquero: {item.goalkeeper || "–"}</p><p>Goleador: {item.scorer || "–"}</p>
                  </div>
                  <div className="bg-white text-black rounded-xl px-5 py-3 font-black text-xl text-center min-w-[80px]">{calculatePoints(item)} pts</div>
                </div>
              ))}
              {rankedPredictions.length === 0 && <p className="text-zinc-400">Todavía no hay predicciones.</p>}
            </div>
          </div>
        )}

        {/* ── ADMIN ──────────────────────────────────────────────────────── */}
        {activeTab === "Admin" && (
          <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
            <h2 className="text-4xl font-black mb-2">Panel Admin</h2>
            <p className="text-zinc-400 mb-8">Resultados diarios, posiciones y control de pagos.</p>

            {!adminUnlocked ? (
              <div className="max-w-md space-y-4">
                <input type="password" value={adminPassword} onChange={e => setAdminPassword(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && unlockAdmin()} placeholder="Clave admin"
                  className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                <button onClick={unlockAdmin} className="bg-white text-black px-6 py-3 rounded-xl font-black hover:scale-105 transition">Entrar como admin</button>
              </div>
            ) : (
              <div className="space-y-12">

                {/* ── RESULTADOS DEL DÍA ──────────────────────────────── */}
                <div>
                  <h3 className="text-2xl font-black mb-1 text-zinc-200">📅 Resultados del día</h3>
                  <button
  onClick={async () => {
    const res = await fetch('/api/sync-results', { method: 'POST' })
    const data = await res.json()
    if (data.ok) { alert(`✅ Sync OK: ${data.synced} partidos actualizados`); loadMatchResults() }
    else alert(`❌ Error: ${data.error}`)
  }}
  className="mb-4 bg-green-600 text-white px-5 py-2 rounded-xl font-bold text-sm hover:bg-green-700 transition"
>
  🔄 Sincronizar resultados ahora
</button>
                  <p className="text-zinc-500 text-sm mb-6">Ingresa el marcador de cada partido. La tabla de posiciones se actualiza automáticamente.</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {groups.map(group => {
                      const groupMatches = generateGroupMatches(group.id)
                      const playedCount  = matchResults.filter(m => m.group_id === group.id).length
                      const allPlayed    = playedCount === 6
                      return (
                        <div key={group.id} className={`rounded-2xl overflow-hidden border ${allPlayed ? "border-green-600/40" : "border-zinc-700"}`}>
                          <div className={`px-5 py-3 flex items-center justify-between ${allPlayed ? "bg-green-900/30" : "bg-zinc-800"}`}>
                            <span className="font-black text-lg">Grupo {group.id}</span>
                            <span className={`text-xs font-bold px-2 py-1 rounded-full ${allPlayed ? "bg-green-600 text-white" : "bg-zinc-700 text-zinc-400"}`}>
                              {playedCount}/6 {allPlayed ? "✓" : ""}
                            </span>
                          </div>
                          <div className="bg-zinc-900 divide-y divide-zinc-800">
                            {groupMatches.map(({ team1, team2 }) => {
                              const existing = getMatchResult(group.id, team1, team2)
                              const key      = `${group.id}_${team1}_${team2}`
                              const draft    = adminScores[key] || { score1: "", score2: "" }
                              return (
                                <div key={key} className="px-4 py-2.5 flex items-center gap-2">
                                  <span className="flex-1 text-right text-xs font-bold truncate text-zinc-300">{team1}</span>
                                  {existing ? (
                                    <div className="flex items-center gap-1 shrink-0">
                                      <span className="bg-green-700 text-white font-black w-8 h-7 rounded-lg flex items-center justify-center text-sm">{existing.score1}</span>
                                      <span className="text-zinc-500 text-xs">–</span>
                                      <span className="bg-green-700 text-white font-black w-8 h-7 rounded-lg flex items-center justify-center text-sm">{existing.score2}</span>
                                      <button onClick={() => deleteMatchResult(group.id, team1, team2)} className="ml-1 text-zinc-600 hover:text-red-400 text-xs transition" title="Borrar">✕</button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1 shrink-0">
                                      <input type="number" min="0" max="20" value={draft.score1}
                                        onChange={e => setAdminScores(p => ({ ...p, [key]: { ...draft, score1: e.target.value } }))}
                                        className="w-10 h-7 text-center rounded-lg bg-zinc-800 border border-zinc-600 text-sm font-black outline-none focus:border-white" placeholder="0" />
                                      <span className="text-zinc-500 text-xs">–</span>
                                      <input type="number" min="0" max="20" value={draft.score2}
                                        onChange={e => setAdminScores(p => ({ ...p, [key]: { ...draft, score2: e.target.value } }))}
                                        className="w-10 h-7 text-center rounded-lg bg-zinc-800 border border-zinc-600 text-sm font-black outline-none focus:border-white" placeholder="0" />
                                      <button onClick={() => saveMatchResult(group.id, team1, team2)}
                                        disabled={draft.score1 === "" || draft.score2 === ""}
                                        className="w-8 h-7 bg-white text-black rounded-lg text-sm font-black hover:bg-zinc-200 disabled:opacity-25 disabled:cursor-not-allowed transition">
                                        ✓
                                      </button>
                                    </div>
                                  )}
                                  <span className="flex-1 text-left text-xs font-bold truncate text-zinc-300">{team2}</span>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* ── ESPECIALES REALES ────────────────────────────────── */}
                <div>
                  <h3 className="text-2xl font-black mb-4 text-zinc-200">🏆 Resultados especiales</h3>
                  <div className="grid md:grid-cols-2 gap-4">
                    <input value={realChampion} onChange={e => setRealChampion(e.target.value)} placeholder="Campeón real" className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                    <input value={realMvp} onChange={e => setRealMvp(e.target.value)} placeholder="MVP real" className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                    <input value={realGoalkeeper} onChange={e => setRealGoalkeeper(e.target.value)} placeholder="Mejor arquero real" className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                    <input value={realScorer} onChange={e => setRealScorer(e.target.value)} placeholder="Goleador real" className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                  </div>
                  <h4 className="text-lg font-black mt-6 mb-4 text-zinc-300">Clasificados por grupo (para calcular puntos)</h4>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {groups.map(group => {
                      const standings = calculateStandings(group.id)
                      const teamList  = standings.length > 0 ? standings.map(s => s.team) : group.teams
                      return (
                        <div key={group.id} className="bg-zinc-800 rounded-xl p-4">
                          <h4 className="font-black mb-3 text-zinc-300 text-sm">Grupo {group.id}</h4>
                          <select value={realGroupResults[group.id]?.first || ""} onChange={e => setRealGroupResults(p => ({ ...p, [group.id]: { ...p[group.id], first: e.target.value } }))}
                            className="w-full rounded-lg bg-zinc-700 border border-zinc-600 px-3 py-2 mb-2 text-sm outline-none">
                            <option value="">1° lugar</option>
                            {teamList.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                          <select value={realGroupResults[group.id]?.second || ""} onChange={e => setRealGroupResults(p => ({ ...p, [group.id]: { ...p[group.id], second: e.target.value } }))}
                            className="w-full rounded-lg bg-zinc-700 border border-zinc-600 px-3 py-2 text-sm outline-none">
                            <option value="">2° lugar</option>
                            {teamList.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>
                      )
                    })}
                  </div>
                  <button onClick={saveRealResults} className="mt-6 bg-white text-black px-8 py-4 rounded-2xl font-black text-lg hover:scale-105 transition">
                    Guardar resultados especiales ✅
                  </button>
                </div>

                {/* ── PAGOS ─────────────────────────────────────────────── */}
                <div>
                  <h3 className="text-2xl font-black mb-2 text-zinc-200">💵 Control de pagos</h3>
                  <p className="text-zinc-500 text-sm mb-4">Pagados: <span className="text-white font-bold">{savedPredictions.filter(p => p.pagado).length}</span> / {savedPredictions.length}</p>
                  <div className="space-y-3">
                    {savedPredictions.map(item => (
                      <div key={item.id} className="flex items-center justify-between bg-zinc-800 rounded-xl px-5 py-4">
                        <div>
                          <p className="font-bold">{item.username}</p>
                          <p className="text-sm text-zinc-400">{item.predictions?.company}</p>
                        </div>
                        <button onClick={() => togglePagado(item.id, item.pagado)}
                          className={`px-5 py-2 rounded-xl font-bold text-sm transition ${item.pagado ? "bg-green-600 text-white hover:bg-green-700" : "bg-zinc-700 text-zinc-300 hover:bg-zinc-600"}`}>
                          {item.pagado ? "✓ Pagó" : "Sin pagar"}
                        </button>
                      </div>
                    ))}
                    {savedPredictions.length === 0 && <p className="text-zinc-500">No hay participantes aún.</p>}
                  </div>
                </div>

              </div>
            )}
          </div>
        )}

        {finalWinner && activeTab !== "Ranking" && activeTab !== "Admin" && (
          <div className="mt-10 bg-emerald-600 rounded-3xl p-10 text-center">
            <p className="text-xl font-bold">Campeón elegido</p>
            <h2 className="text-5xl font-black mt-3">{finalWinner}</h2>
          </div>
        )}

      </div>
    </main>
  )
}