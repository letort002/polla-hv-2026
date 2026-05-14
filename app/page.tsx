"use client"
import { useEffect, useState } from "react"
import { groups } from "@/lib/groups"
import { roundOf32 } from "@/lib/matches"
import { supabase } from "@/lib/supabase"

const tabs = [
  "Grupos", "Especiales", "Ronda 32", "Octavos",
  "Cuartos", "Semis", "Final", "Ranking", "Admin",
]

// ─── Tipos ────────────────────────────────────────────────────────────────────

type GroupPredictions = Record<string, string[]>

type PredictionsData = {
  company: string
  groups: GroupPredictions
  round32Winners: Record<number, string>
  round16Winners: Record<number, string>
  quarterWinners: Record<number, string>
  semiWinners: Record<number, string>
  thirdPlaceWinner: string
  finalWinner: string
}

type SavedPrediction = {
  id: number
  username: string
  champion: string
  mvp: string
  goalkeeper: string
  scorer: string
  predictions: PredictionsData | null
  pagado: boolean
  created_at: string
}

type GroupResult = { first: string; second: string }

// ─── Componente principal ─────────────────────────────────────────────────────

export default function Home() {
  const [registered, setRegistered]   = useState(false)
  const [showIntro, setShowIntro]     = useState(true)
  const [activeTab, setActiveTab]     = useState("Grupos")

  const [username, setUsername] = useState("")
  const [company, setCompany]   = useState("")

  const [predictions,      setPredictions]      = useState<Record<string, string[]>>({})
  const [round32Winners,   setRound32Winners]   = useState<Record<number, string>>({})
  const [round16Winners,   setRound16Winners]   = useState<Record<number, string>>({})
  const [quarterWinners,   setQuarterWinners]   = useState<Record<number, string>>({})
  const [semiWinners,      setSemiWinners]      = useState<Record<number, string>>({})
  const [finalWinner,      setFinalWinner]      = useState("")
  const [thirdPlaceWinner, setThirdPlaceWinner] = useState("")

  const [mvp,            setMvp]            = useState("")
  const [bestGoalkeeper, setBestGoalkeeper] = useState("")
  const [topScorer,      setTopScorer]      = useState("")

  const [savedPredictions, setSavedPredictions] = useState<SavedPrediction[]>([])

  // ── Admin ──────────────────────────────────────────────────────────────────
  const [adminPassword,   setAdminPassword]   = useState("")
  const [adminUnlocked,   setAdminUnlocked]   = useState(false)

  // Resultados reales cargados desde Supabase
  const [realChampion,     setRealChampion]     = useState("")
  const [realMvp,          setRealMvp]          = useState("")
  const [realGoalkeeper,   setRealGoalkeeper]   = useState("")
  const [realScorer,       setRealScorer]       = useState("")
  const [realGroupResults, setRealGroupResults] = useState<Record<string, GroupResult>>({})

  // ── PARCHE 1: Cargar resultados reales desde Supabase al montar ────────────
  const loadResults = async () => {
    const { data } = await supabase
      .from("results")
      .select("real_results")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()

    if (data?.real_results) {
      const r = data.real_results as {
        champion?: string; mvp?: string; goalkeeper?: string
        scorer?: string; group_results?: Record<string, GroupResult>
      }
      setRealChampion(r.champion || "")
      setRealMvp(r.mvp || "")
      setRealGoalkeeper(r.goalkeeper || "")
      setRealScorer(r.scorer || "")
      if (r.group_results) setRealGroupResults(r.group_results)
    }
  }

  const loadPredictions = async () => {
    const { data, error } = await supabase
      .from("predictions")
      .select("id, username, champion, mvp, goalkeeper, scorer, predictions, pagado, created_at")
      .order("created_at", { ascending: false })

    if (error) { console.error(error); return }
    setSavedPredictions(data || [])
  }

  // ── PARCHE 2: Persistencia de sesión con localStorage ─────────────────────
  useEffect(() => {
    const savedUser    = localStorage.getItem("polla_username")
    const savedCompany = localStorage.getItem("polla_company")
    if (savedUser && savedCompany) {
      setUsername(savedUser)
      setCompany(savedCompany)
      setRegistered(true)
      setShowIntro(false)
    }
    loadPredictions()
    loadResults()          // ← PARCHE 1 en acción
  }, [])

  // ── Registro ───────────────────────────────────────────────────────────────
  const startPrediction = () => {
    if (!username.trim() || !company.trim()) {
      alert("Completa tu nombre y empresa/área")
      return
    }
    // PARCHE 2: guardar en localStorage
    localStorage.setItem("polla_username", username.trim())
    localStorage.setItem("polla_company", company.trim())
    setRegistered(true)
  }

  const cerrarSesion = () => {
    localStorage.removeItem("polla_username")
    localStorage.removeItem("polla_company")
    setUsername("")
    setCompany("")
    setRegistered(false)
    setShowIntro(true)
  }

  // ── Guardar predicción ─────────────────────────────────────────────────────
  const savePrediction = async () => {
    if (!username || !company || !finalWinner) {
      alert("Completa tus datos y elige un campeón en la pestaña Final")
      return
    }

    const { data: existing } = await supabase
      .from("predictions")
      .select("id")
      .eq("username", username)
      .maybeSingle()

    if (existing) {
      // Actualizar predicción existente
      const { error } = await supabase
        .from("predictions")
        .update({
          predictions: { company, groups: predictions, round32Winners, round16Winners, quarterWinners, semiWinners, thirdPlaceWinner, finalWinner },
          mvp, goalkeeper: bestGoalkeeper, scorer: topScorer, champion: finalWinner,
        })
        .eq("id", existing.id)

      if (error) { console.error(error); alert("Error actualizando predicción"); return }
      alert("Predicción actualizada ✅")
    } else {
      const { error } = await supabase.from("predictions").insert({
        username, champion: finalWinner,
        predictions: { company, groups: predictions, round32Winners, round16Winners, quarterWinners, semiWinners, thirdPlaceWinner, finalWinner },
        mvp, goalkeeper: bestGoalkeeper, scorer: topScorer,
        pagado: false,
      })

      if (error) { console.error(error); alert("Error guardando predicción"); return }
      alert("Predicción guardada 🔥")
    }

    loadPredictions()
    setActiveTab("Ranking")
  }

  // ── PARCHE 3: Verificar contraseña admin en el servidor ───────────────────
  const unlockAdmin = async () => {
    try {
      const res = await fetch("/api/verify-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: adminPassword }),
      })
      if (res.ok) {
        setAdminUnlocked(true)
      } else {
        alert("Clave incorrecta")
        setAdminPassword("")
      }
    } catch {
      alert("Error de conexión")
    }
  }

  // ── PARCHE 4: Guardar resultados reales (upsert, no duplicar) ─────────────
  const saveRealResults = async () => {
    const payload = {
      champion: realChampion, mvp: realMvp,
      goalkeeper: realGoalkeeper, scorer: realScorer,
      group_results: realGroupResults,
    }

    const { data: existing } = await supabase
      .from("results").select("id").limit(1).maybeSingle()

    let error
    if (existing) {
      ;({ error } = await supabase.from("results").update({ real_results: payload }).eq("id", existing.id))
    } else {
      ;({ error } = await supabase.from("results").insert({ real_results: payload }))
    }

    if (error) { console.error(error); alert("Error guardando resultados"); return }
    alert("Resultados guardados ✅")
    loadPredictions() // refrescar ranking
  }

  // ── PARCHE 5: Marcar pago ─────────────────────────────────────────────────
  const togglePagado = async (id: number, currentStatus: boolean) => {
    const { error } = await supabase
      .from("predictions")
      .update({ pagado: !currentStatus })
      .eq("id", id)

    if (!error) {
      setSavedPredictions(prev =>
        prev.map(p => p.id === id ? { ...p, pagado: !currentStatus } : p)
      )
    }
  }

  // ── PARCHE 6: calculatePoints incluye grupos ──────────────────────────────
  const calculatePoints = (item: SavedPrediction) => {
    let points = 0

    // Especiales
    if (realChampion    && item.champion   === realChampion)    points += 12
    if (realMvp         && item.mvp        === realMvp)         points += 10
    if (realGoalkeeper  && item.goalkeeper === realGoalkeeper)  points += 8
    if (realScorer      && item.scorer     === realScorer)      points += 8

    // Fase de grupos (3 pts por 1°, 2 pts por 2°)
    if (item.predictions?.groups && Object.keys(realGroupResults).length > 0) {
      Object.entries(realGroupResults).forEach(([gid, result]) => {
        const preds = item.predictions?.groups[gid] || []
        if (result.first  && preds[0] === result.first)  points += 3
        if (result.second && preds[1] === result.second) points += 2
      })
    }

    return points
  }

  // ── Lógica de grupos ───────────────────────────────────────────────────────
  const handleSelect = (groupId: string, team: string) => {
    const current = predictions[groupId] || []
    if (current.includes(team)) {
      setPredictions({ ...predictions, [groupId]: current.filter(t => t !== team) })
      return
    }
    const totalThirdsSelected = Object.values(predictions).filter(t => t.length >= 3).length
    if (current.length === 2 && totalThirdsSelected >= 8) return
    if (current.length >= 3) return
    setPredictions({ ...predictions, [groupId]: [...current, team] })
  }

  const getTeamBySlot = (slot: string) => {
    const position = Number(slot[0]) - 1
    const groupId  = slot[1]
    return predictions[groupId]?.[position] || slot
  }

  // PARCHE 7: validar grupos completos antes de Ronda 32
  const totalGroupsComplete = Object.values(predictions).filter(t => t.length >= 2).length
  const allGroupsComplete   = totalGroupsComplete === 12

  // ── Derivados de llaves ────────────────────────────────────────────────────
  const round16Matches  = Array.from({ length: 8 }, (_, i) => [round32Winners[i * 2], round32Winners[i * 2 + 1]])
  const quarterMatches  = Array.from({ length: 4 }, (_, i) => [round16Winners[i * 2], round16Winners[i * 2 + 1]])
  const semiMatches     = [[quarterWinners[0], quarterWinners[1]], [quarterWinners[2], quarterWinners[3]]]
  const finalMatch      = [semiWinners[0], semiWinners[1]]
  const thirdPlaceMatch = [
    semiMatches[0].find(t => t && t !== semiWinners[0]),
    semiMatches[1].find(t => t && t !== semiWinners[1]),
  ]

  const rankedPredictions = [...savedPredictions].sort((a, b) => calculatePoints(b) - calculatePoints(a))

  // ── Render de partido de llaves ────────────────────────────────────────────
  const renderMatch = (
    title: string, teamA: string, teamB: string,
    winner: string | undefined, onSelect: (t: string) => void,
    color = "bg-purple-600"
  ) => (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
      <p className="text-zinc-500 font-bold mb-3">{title}</p>
      <div className="space-y-2">
        {[teamA, teamB].map((team, i) => (
          <button
            key={`${title}-${team}-${i}`}
            onClick={() => onSelect(team)}
            className={`w-full text-left rounded-xl p-3 font-bold transition text-sm ${
              winner === team ? color : "bg-zinc-800 hover:bg-black/40 border border-white/10"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-zinc-700 flex items-center justify-center text-sm font-black">
                {team === "Estados Unidos" ? "USA"
                  : team === "Corea del Sur" ? "KOR"
                  : team === "Costa de Marfil" ? "CIV"
                  : team === "Países Bajos" ? "NED"
                  : team === "Arabia Saudita" ? "KSA"
                  : team.slice(0, 3).toUpperCase()}
              </div>
              <span className="font-bold">{team}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  )

  // ── PANTALLA: Intro ────────────────────────────────────────────────────────
  if (showIntro) {
    return (
      <main className="min-h-screen relative overflow-hidden text-white flex items-center justify-center px-6">
        <div className="absolute inset-0">
          <img src="/fondo-estadio.jpg" alt="Fondo estadio" className="w-full h-full object-cover opacity-70" />
        </div>
        <div className="absolute inset-0 bg-black/50" />
        <div className="relative z-10 text-center max-w-3xl">
          <div className="flex justify-center items-center gap-8 mb-8">
            <img src="/logo-mundial.jpg" alt="Logo Mundial" className="w-32 h-32 object-contain" />
            <img src="/hoja-verde-logo.jpg" alt="Logo Hoja Verde" className="w-28 h-28 rounded-full object-cover bg-white" />
          </div>
          <h1 className="text-5xl md:text-7xl font-black tracking-tight">POLLA MUNDIALISTA HV 2026</h1>
          <p className="text-zinc-300 mt-5 text-xl">Predice, compite y demuestra quién sabe más de fútbol.</p>
          <button
            onClick={() => setShowIntro(false)}
            className="mt-10 bg-white text-black px-10 py-4 rounded-2xl font-black text-lg hover:scale-105 transition"
          >
            Entrar a la polla
          </button>
        </div>
      </main>
    )
  }

  // ── PANTALLA: Registro ─────────────────────────────────────────────────────
  if (!registered) {
    return (
      <main className="min-h-screen relative overflow-hidden text-white flex items-center justify-center px-6">
        <div className="absolute inset-0">
          <img src="/fondo-estadio.jpg" alt="Fondo estadio" className="w-full h-full object-cover opacity-70" />
        </div>
        <div className="absolute inset-0 bg-black/55" />
        <div className="relative z-10 w-full max-w-xl bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 shadow-2xl">
          <div className="flex items-center justify-center gap-6 mb-8">
            <img src="/logo-mundial.jpg" alt="Logo Mundial" className="w-24 h-24 object-contain" />
            <img src="/hoja-verde-logo.jpg" alt="Logo Hoja Verde" className="w-24 h-24 rounded-full object-cover bg-white" />
          </div>
          <h1 className="text-4xl font-black text-center">Registro de participante</h1>
          <p className="text-zinc-300 text-center mt-3 mb-8">Ingresa tus datos para empezar tu predicción mundialista.</p>
          <div className="space-y-4">
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Nombre completo"
              className="w-full rounded-xl bg-black/40 border border-white/20 px-4 py-3 outline-none focus:border-white"
            />
            <input
              value={company}
              onChange={e => setCompany(e.target.value)}
              placeholder="Empresa (ej: HV, FM, JG, CM, Alinatura)"
              className="w-full rounded-xl bg-black/40 border border-white/20 px-4 py-3 outline-none focus:border-white"
            />
            <button
              onClick={startPrediction}
              className="w-full bg-white text-black px-6 py-4 rounded-xl font-black hover:scale-105 transition"
            >
              Empezar predicción
            </button>
          </div>
        </div>
      </main>
    )
  }

  // ── PANTALLA: Principal ────────────────────────────────────────────────────
  return (
    <main className="min-h-screen text-white relative overflow-hidden">
      <div className="absolute inset-0">
        <img src="/fondo-estadio.jpg" alt="Fondo" className="w-full h-full object-cover opacity-70" />
      </div>
      <div className="absolute inset-0 bg-black/40" />

      <div className="relative z-10">
        <div className="max-w-7xl mx-auto px-6 py-10">

          {/* Header */}
          <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
            <div className="flex items-center gap-6">
              <img src="/logo-mundial.jpg" alt="Mundial" className="w-20 h-20 object-contain" />
              <img src="/hoja-verde-logo.jpg" alt="Hoja Verde" className="w-16 h-16 rounded-full object-cover" />
            </div>
            <div className="text-right">
              <p className="text-zinc-400 text-sm">Participante</p>
              <p className="font-black text-lg">{username}</p>
              <p className="text-zinc-400 text-sm">{company}</p>
              {/* PARCHE 2: botón cerrar sesión */}
              <button
                onClick={cerrarSesion}
                className="text-xs text-zinc-500 hover:text-zinc-300 mt-1 underline"
              >
                Cambiar usuario
              </button>
            </div>
          </div>

          <h1 className="text-5xl font-black tracking-tight">POLLA MUNDIALISTA HV 2026</h1>

          {/* Tabs */}
          <div className="mt-8 flex gap-3 overflow-x-auto pb-3">
            {tabs.map(tab => (
              <button
                key={tab}
                onClick={() => { setActiveTab(tab); if (tab === "Ranking") loadPredictions() }}
                className={`whitespace-nowrap px-5 py-3 rounded-xl font-bold transition ${
                  activeTab === tab ? "bg-white text-black" : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* ── TAB: Grupos ─────────────────────────────────────────────────── */}
          {activeTab === "Grupos" && (
            <div className="mt-10">
              <p className="text-zinc-400 mb-6 text-sm">
                Selecciona el 1° y 2° de cada grupo. También puedes marcar un 3° (hasta 8 en total para la Ronda de 32).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {groups.map(group => {
                  const selected = predictions[group.id] || []
                  return (
                    <div key={group.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
                      <h2 className="text-2xl font-bold mb-4">Grupo {group.id}</h2>
                      <div className="space-y-3">
                        {group.teams.map(team => {
                          const position = selected.indexOf(team)
                          return (
                            <button
                              key={`${group.id}-${team}`}
                              onClick={() => handleSelect(group.id, team)}
                              className={`w-full text-left rounded-xl px-4 py-3 transition ${
                                position === 0 ? "bg-green-600"
                                : position === 1 ? "bg-blue-600"
                                : position === 2 ? "bg-yellow-500 text-black"
                                : "bg-zinc-800 hover:bg-zinc-700"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                  <div className="w-10 h-10 rounded-lg bg-zinc-700 flex items-center justify-center text-sm font-black">
                                    {team === "Estados Unidos" ? "USA"
                                      : team === "Corea del Sur" ? "KOR"
                                      : team === "Costa de Marfil" ? "CIV"
                                      : team === "Países Bajos" ? "NED"
                                      : team === "Arabia Saudita" ? "KSA"
                                      : team.slice(0, 3).toUpperCase()}
                                  </div>
                                  <span className="font-bold">{team}</span>
                                </div>
                                {position !== -1 && <span className="font-bold">{position + 1}°</span>}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* ── TAB: Especiales ─────────────────────────────────────────────── */}
          {activeTab === "Especiales" && (
            <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
              <h2 className="text-4xl font-black mb-2">Predicciones especiales</h2>
              <p className="text-zinc-400 mb-8">MVP, goleador y mejor arquero.</p>
              <div className="grid md:grid-cols-3 gap-6">
                <input value={mvp} onChange={e => setMvp(e.target.value)} placeholder="MVP del Mundial"
                  className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                <input value={bestGoalkeeper} onChange={e => setBestGoalkeeper(e.target.value)} placeholder="Mejor arquero"
                  className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                <input value={topScorer} onChange={e => setTopScorer(e.target.value)} placeholder="Goleador"
                  className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
              </div>
            </div>
          )}

          {/* ── TAB: Ronda 32 ───────────────────────────────────────────────── */}
          {activeTab === "Ronda 32" && (
            <div className="mt-10">
              {/* PARCHE 7: advertencia si grupos incompletos */}
              {!allGroupsComplete && (
                <div className="mb-6 bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 text-yellow-400 text-sm">
                  ⚠️ Tienes <strong>{12 - totalGroupsComplete} grupos sin completar</strong>. Los partidos de esos grupos mostrarán el código del slot hasta que los llenes en la pestaña Grupos.
                </div>
              )}
              <div className="grid md:grid-cols-2 gap-6">
                {roundOf32.map((match, index) => (
                  <div key={`r32-${index}`}>
                    {renderMatch(`Partido ${index + 1}`, getTeamBySlot(match[0]), getTeamBySlot(match[1]),
                      round32Winners[index], team => setRound32Winners({ ...round32Winners, [index]: team }), "bg-purple-600")}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── TAB: Octavos ────────────────────────────────────────────────── */}
          {activeTab === "Octavos" && (
            <div className="mt-10 grid md:grid-cols-2 gap-6">
              {round16Matches.map((match, index) => (
                <div key={`octavos-${index}`}>
                  {renderMatch(`Octavo ${index + 1}`,
                    match[0] || `Ganador P${index * 2 + 1}`, match[1] || `Ganador P${index * 2 + 2}`,
                    round16Winners[index], team => setRound16Winners({ ...round16Winners, [index]: team }), "bg-pink-600")}
                </div>
              ))}
            </div>
          )}

          {/* ── TAB: Cuartos ────────────────────────────────────────────────── */}
          {activeTab === "Cuartos" && (
            <div className="mt-10 grid md:grid-cols-2 gap-6">
              {quarterMatches.map((match, index) => (
                <div key={`cuartos-${index}`}>
                  {renderMatch(`Cuarto ${index + 1}`,
                    match[0] || `Ganador O${index * 2 + 1}`, match[1] || `Ganador O${index * 2 + 2}`,
                    quarterWinners[index], team => setQuarterWinners({ ...quarterWinners, [index]: team }), "bg-orange-600")}
                </div>
              ))}
            </div>
          )}

          {/* ── TAB: Semis ──────────────────────────────────────────────────── */}
          {activeTab === "Semis" && (
            <div className="mt-10 grid md:grid-cols-2 gap-6">
              {semiMatches.map((match, index) => (
                <div key={`semi-${index}`}>
                  {renderMatch(`Semifinal ${index + 1}`,
                    match[0] || `Ganador C${index * 2 + 1}`, match[1] || `Ganador C${index * 2 + 2}`,
                    semiWinners[index], team => setSemiWinners({ ...semiWinners, [index]: team }), "bg-red-600")}
                </div>
              ))}
            </div>
          )}

          {/* ── TAB: Final ──────────────────────────────────────────────────── */}
          {activeTab === "Final" && (
            <div className="mt-10">
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  {renderMatch("Tercer puesto",
                    thirdPlaceMatch[0] || "Perdedor SF1", thirdPlaceMatch[1] || "Perdedor SF2",
                    thirdPlaceWinner, setThirdPlaceWinner, "bg-cyan-600")}
                </div>
                <div>
                  {renderMatch("Final",
                    finalMatch[0] || "Ganador SF1", finalMatch[1] || "Ganador SF2",
                    finalWinner, setFinalWinner, "bg-emerald-600")}
                </div>
              </div>
              <div className="mt-10 flex justify-center">
                <button onClick={savePrediction}
                  className="bg-white text-black px-8 py-4 rounded-2xl font-black text-lg hover:scale-105 transition">
                  Guardar predicción final 🔥
                </button>
              </div>
            </div>
          )}

          {/* ── TAB: Ranking ────────────────────────────────────────────────── */}
          {activeTab === "Ranking" && (
            <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
              <h2 className="text-4xl font-black mb-2">Ranking</h2>
              <p className="text-zinc-400 mb-8 text-sm">
                Puntos: 1° grupo (3 pts) · 2° grupo (2 pts) · Campeón (12) · MVP (10) · Arquero (8) · Goleador (8)
              </p>
              <div className="space-y-4">
                {rankedPredictions.map((item, index) => (
                  <div key={item.id}
                    className={`bg-zinc-800 rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${
                      item.username === username ? "ring-2 ring-white/30" : ""
                    }`}
                  >
                    <div>
                      <p className="text-zinc-400 font-bold">#{index + 1}</p>
                      <h3 className="text-2xl font-black flex items-center gap-3">
                        {item.username}
                        {/* PARCHE 5: indicador de pago visible en ranking */}
                        <span className={`text-xs font-bold px-2 py-1 rounded-full ${
                          item.pagado ? "bg-green-600 text-white" : "bg-zinc-700 text-zinc-400"
                        }`}>
                          {item.pagado ? "✓ Pagó" : "Pendiente"}
                        </span>
                      </h3>
                      <p className="text-zinc-400">{item.predictions?.company}</p>
                      <p className="text-zinc-400">Campeón: <span className="text-white">{item.champion}</span></p>
                    </div>
                    <div className="text-sm text-zinc-300">
                      <p>MVP: {item.mvp || "–"}</p>
                      <p>Arquero: {item.goalkeeper || "–"}</p>
                      <p>Goleador: {item.scorer || "–"}</p>
                    </div>
                    <div className="bg-white text-black rounded-xl px-5 py-3 font-black text-xl text-center min-w-[80px]">
                      {calculatePoints(item)} pts
                    </div>
                  </div>
                ))}
                {rankedPredictions.length === 0 && (
                  <p className="text-zinc-400">Todavía no hay predicciones guardadas.</p>
                )}
              </div>
            </div>
          )}

          {/* ── TAB: Admin ──────────────────────────────────────────────────── */}
          {activeTab === "Admin" && (
            <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
              <h2 className="text-4xl font-black mb-2">Panel Admin</h2>
              <p className="text-zinc-400 mb-8">Resultados reales, grupos y control de pagos.</p>

              {!adminUnlocked ? (
                <div className="max-w-md space-y-4">
                  <input
                    type="password"
                    value={adminPassword}
                    onChange={e => setAdminPassword(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && unlockAdmin()}
                    placeholder="Clave admin"
                    className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white"
                  />
                  <button onClick={unlockAdmin}
                    className="bg-white text-black px-6 py-3 rounded-xl font-black hover:scale-105 transition">
                    Entrar como admin
                  </button>
                </div>
              ) : (
                <div className="space-y-10">

                  {/* Especiales reales */}
                  <div>
                    <h3 className="text-xl font-black mb-4 text-zinc-300">🏆 Resultados especiales</h3>
                    <div className="grid md:grid-cols-2 gap-4">
                      <input value={realChampion} onChange={e => setRealChampion(e.target.value)}
                        placeholder="Campeón real"
                        className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                      <input value={realMvp} onChange={e => setRealMvp(e.target.value)}
                        placeholder="MVP real"
                        className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                      <input value={realGoalkeeper} onChange={e => setRealGoalkeeper(e.target.value)}
                        placeholder="Mejor arquero real"
                        className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                      <input value={realScorer} onChange={e => setRealScorer(e.target.value)}
                        placeholder="Goleador real"
                        className="rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white" />
                    </div>
                  </div>

                  {/* Resultados de grupos */}
                  <div>
                    <h3 className="text-xl font-black mb-4 text-zinc-300">📊 Resultados por grupo</h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {groups.map(group => (
                        <div key={group.id} className="bg-zinc-800 rounded-xl p-4">
                          <h4 className="font-black mb-3 text-zinc-300">Grupo {group.id}</h4>
                          <select
                            value={realGroupResults[group.id]?.first || ""}
                            onChange={e => setRealGroupResults(prev => ({
                              ...prev, [group.id]: { ...prev[group.id], first: e.target.value }
                            }))}
                            className="w-full rounded-lg bg-zinc-700 border border-zinc-600 px-3 py-2 mb-2 text-sm outline-none"
                          >
                            <option value="">1° lugar</option>
                            {group.teams.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                          <select
                            value={realGroupResults[group.id]?.second || ""}
                            onChange={e => setRealGroupResults(prev => ({
                              ...prev, [group.id]: { ...prev[group.id], second: e.target.value }
                            }))}
                            className="w-full rounded-lg bg-zinc-700 border border-zinc-600 px-3 py-2 text-sm outline-none"
                          >
                            <option value="">2° lugar</option>
                            {group.teams.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button onClick={saveRealResults}
                    className="bg-white text-black px-8 py-4 rounded-2xl font-black text-lg hover:scale-105 transition">
                    Guardar todos los resultados ✅
                  </button>

                  {/* Control de pagos */}
                  <div>
                    <h3 className="text-xl font-black mb-2 text-zinc-300">💵 Control de pagos</h3>
                    <p className="text-zinc-500 text-sm mb-4">
                      Pagados: {savedPredictions.filter(p => p.pagado).length} / {savedPredictions.length}
                    </p>
                    <div className="space-y-3">
                      {savedPredictions.map(item => (
                        <div key={item.id}
                          className="flex items-center justify-between bg-zinc-800 rounded-xl px-5 py-4">
                          <div>
                            <p className="font-bold">{item.username}</p>
                            <p className="text-sm text-zinc-400">{item.predictions?.company}</p>
                          </div>
                          <button
                            onClick={() => togglePagado(item.id, item.pagado)}
                            className={`px-5 py-2 rounded-xl font-bold text-sm transition ${
                              item.pagado
                                ? "bg-green-600 text-white hover:bg-green-700"
                                : "bg-zinc-700 text-zinc-300 hover:bg-zinc-600"
                            }`}
                          >
                            {item.pagado ? "✓ Pagó" : "Sin pagar"}
                          </button>
                        </div>
                      ))}
                      {savedPredictions.length === 0 && (
                        <p className="text-zinc-500">No hay participantes aún.</p>
                      )}
                    </div>
                  </div>

                </div>
              )}
            </div>
          )}

          {/* Banner campeón elegido */}
          {finalWinner && activeTab !== "Ranking" && activeTab !== "Admin" && (
            <div className="mt-10 bg-emerald-600 rounded-3xl p-10 text-center">
              <p className="text-xl font-bold">Campeón elegido</p>
              <h2 className="text-5xl font-black mt-3">{finalWinner}</h2>
            </div>
          )}

        </div>
      </div>
    </main>
  )
}
