"use client"
import { useEffect, useState } from "react"
import { groups } from "@/lib/groups"
import { roundOf32 } from "@/lib/matches"
import { supabase } from "@/lib/supabase"

const tabs = [
  "Grupos",
  "Especiales",
  "Ronda 32",
  "Octavos",
  "Cuartos",
  "Semis",
  "Final",
  "Ranking",
  "Admin",
]

const flags: Record<string, string> = {
  "Sudáfrica": "https://flagcdn.com/w40/za.png",
  "Bosnia": "https://flagcdn.com/w40/ba.png",
  "Alemania": "https://flagcdn.com/w40/de.png",
  "Corea del Sur": "https://flagcdn.com/w40/kr.png",
  "Países Bajos": "https://flagcdn.com/w40/nl.png",
  "Marruecos": "https://flagcdn.com/w40/ma.png",
  "Brasil": "https://flagcdn.com/w40/br.png",
  "Japón": "https://flagcdn.com/w40/jp.png",
  "Ecuador": "https://flagcdn.com/w40/ec.png",
  "Qatar": "https://flagcdn.com/w40/qa.png",
  "México": "https://flagcdn.com/w40/mx.png",
  "Argentina": "https://flagcdn.com/w40/ar.png",
  "España": "https://flagcdn.com/w40/es.png",
  "Portugal": "https://flagcdn.com/w40/pt.png",
  "Croacia": "https://flagcdn.com/w40/hr.png",
  "Estados Unidos": "https://flagcdn.com/w40/us.png",
  "Canadá": "https://flagcdn.com/w40/ca.png",
  "Suiza": "https://flagcdn.com/w40/ch.png",
  "Inglaterra": "https://flagcdn.com/w40/gb.png",
}

type SavedPrediction = {
  id: number
  username: string
  champion: string
  mvp: string
  goalkeeper: string
  scorer: string
  created_at: string
}

export default function Home() {
  const [registered, setRegistered] = useState(false)
  const [showIntro, setShowIntro] = useState(true)
  const [activeTab, setActiveTab] = useState("Grupos")

  const [username, setUsername] = useState("")
  const [company, setCompany] = useState("")

  const [predictions, setPredictions] = useState<Record<string, string[]>>({})
  const [round32Winners, setRound32Winners] = useState<Record<number, string>>({})
  const [round16Winners, setRound16Winners] = useState<Record<number, string>>({})
  const [quarterWinners, setQuarterWinners] = useState<Record<number, string>>({})
  const [semiWinners, setSemiWinners] = useState<Record<number, string>>({})
  const [finalWinner, setFinalWinner] = useState("")
  const [thirdPlaceWinner, setThirdPlaceWinner] = useState("")

  const [mvp, setMvp] = useState("")
  const [bestGoalkeeper, setBestGoalkeeper] = useState("")
  const [topScorer, setTopScorer] = useState("")

  const [savedPredictions, setSavedPredictions] = useState<SavedPrediction[]>([])

  const [adminPassword, setAdminPassword] = useState("")
  const [adminUnlocked, setAdminUnlocked] = useState(false)

  const [realChampion, setRealChampion] = useState("")
  const [realMvp, setRealMvp] = useState("")
  const [realGoalkeeper, setRealGoalkeeper] = useState("")
  const [realScorer, setRealScorer] = useState("")

  const loadPredictions = async () => {
    const { data, error } = await supabase
      .from("predictions")
      .select("id, username, champion, mvp, goalkeeper, scorer, created_at")
      .order("created_at", { ascending: false })

    if (error) {
      console.log(error)
      return
    }

    setSavedPredictions(data || [])
  }

  useEffect(() => {
    loadPredictions()
  }, [])

  const startPrediction = () => {
    if (!username || !company) {
      alert("Completa tu nombre y empresa/área")
      return
    }

    setRegistered(true)
  }

  const savePrediction = async () => {
    if (!username || !company || !finalWinner) {
      alert("Completa tus datos y campeón")
      return
    }

    const { data: existingPrediction } = await supabase
      .from("predictions")
      .select("id")
      .eq("username", username)
      .maybeSingle()

    if (existingPrediction) {
      alert("Ya existe una predicción guardada con este nombre")
      return
    }

    const { error } = await supabase.from("predictions").insert({
      username,
      predictions: {
        company,
        groups: predictions,
        round32Winners,
        round16Winners,
        quarterWinners,
        semiWinners,
        thirdPlaceWinner,
        finalWinner,
      },
      mvp,
      goalkeeper: bestGoalkeeper,
      scorer: topScorer,
      champion: finalWinner,
    })

    if (error) {
      console.log(error)
      alert("Error guardando predicción")
      return
    }

    alert("Predicción guardada 🔥")
    loadPredictions()
    setActiveTab("Ranking")
  }

  const unlockAdmin = () => {
    if (adminPassword !== "HVADMIN2026") {
      alert("Clave incorrecta")
      return
    }

    setAdminUnlocked(true)
  }

  const saveRealResults = async () => {
    const { error } = await supabase.from("results").insert({
      real_results: {
        champion: realChampion,
        mvp: realMvp,
        goalkeeper: realGoalkeeper,
        scorer: realScorer,
      },
    })

    if (error) {
      console.log(error)
      alert("Error guardando resultados")
      return
    }

    alert("Resultados reales guardados 🔥")
  }

  const calculatePoints = (item: SavedPrediction) => {
    let points = 0

    if (realChampion && item.champion === realChampion) points += 12
    if (realMvp && item.mvp === realMvp) points += 10
    if (realGoalkeeper && item.goalkeeper === realGoalkeeper) points += 8
    if (realScorer && item.scorer === realScorer) points += 8

    return points
  }

  const handleSelect = (groupId: string, team: string) => {
    const current = predictions[groupId] || []

    if (current.includes(team)) {
      setPredictions({
        ...predictions,
        [groupId]: current.filter((t) => t !== team),
      })
      return
    }

    if (current.length >= 2) {
      const totalThirdsSelected = Object.values(predictions).filter(
        (teams) => teams.length >= 3
      ).length

      if (current.length === 2 && totalThirdsSelected >= 8) return
      if (current.length >= 3) return
    }

    setPredictions({
      ...predictions,
      [groupId]: [...current, team],
    })
  }

  const getTeamBySlot = (slot: string) => {
    const position = Number(slot[0]) - 1
    const groupId = slot[1]
    return predictions[groupId]?.[position] || slot
  }

  const round16Matches = [
    [round32Winners[0], round32Winners[1]],
    [round32Winners[2], round32Winners[3]],
    [round32Winners[4], round32Winners[5]],
    [round32Winners[6], round32Winners[7]],
    [round32Winners[8], round32Winners[9]],
    [round32Winners[10], round32Winners[11]],
    [round32Winners[12], round32Winners[13]],
    [round32Winners[14], round32Winners[15]],
  ]

  const quarterMatches = [
    [round16Winners[0], round16Winners[1]],
    [round16Winners[2], round16Winners[3]],
    [round16Winners[4], round16Winners[5]],
    [round16Winners[6], round16Winners[7]],
  ]

  const semiMatches = [
    [quarterWinners[0], quarterWinners[1]],
    [quarterWinners[2], quarterWinners[3]],
  ]

  const finalMatch = [semiWinners[0], semiWinners[1]]

  const thirdPlaceMatch = [
    semiMatches[0].find((team) => team && team !== semiWinners[0]),
    semiMatches[1].find((team) => team && team !== semiWinners[1]),
  ]

  const rankedPredictions = [...savedPredictions].sort(
    (a, b) => calculatePoints(b) - calculatePoints(a)
  )

  const renderMatch = (
    title: string,
    teamA: string,
    teamB: string,
    winner: string | undefined,
    onSelect: (team: string) => void,
    color = "bg-purple-600"
  ) => (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
      <p className="text-zinc-500 font-bold mb-3">{title}</p>

      <div className="space-y-2">
        {[teamA, teamB].map((team, index) => (
          <button
            key={`${title}-${team}-${index}`}
            onClick={() => onSelect(team)}
            className={`
              w-full text-left rounded-xl p-3 font-bold transition text-sm
              ${winner === team ? color : "bg-zinc-800 hover:bg-black/40 border border-white/10"}
            `}
          >
            <div className="flex items-center gap-3">
  <div className="w-10 h-10 rounded-lg bg-zinc-700 flex items-center justify-center text-sm font-black">
  {
    team === "Estados Unidos"
      ? "USA"
      : team === "Corea del Sur"
      ? "KOR"
      : team === "Costa de Marfil"
      ? "CIV"
      : team === "Países Bajos"
      ? "NED"
      : team === "Arabia Saudita"
      ? "KSA"
      : team.slice(0, 3).toUpperCase()
  }

</div>
<span className="font-bold">{team}</span>
</div>
          </button>
        ))}
      </div>
    </div>
  )
if (showIntro) {
  return (
    <main className="min-h-screen relative overflow-hidden text-white flex items-center justify-center px-6">
      <div className="absolute inset-0">
        <img
          src="/fondo-estadio.jpg"
          alt="Fondo estadio"
          className="w-full h-full object-cover opacity-70"
        />
      </div>

      <div className="absolute inset-0 bg-black/50" />

      <div className="relative z-10 text-center max-w-3xl">
        <div className="flex justify-center items-center gap-8 mb-8">
          <img
            src="/logo-mundial.jpg"
            alt="Logo Mundial"
            className="w-32 h-32 object-contain"
          />

          <img
            src="/hoja-verde-logo.jpg"
            alt="Logo Hoja Verde"
            className="w-28 h-28 rounded-full object-cover bg-white"
          />
        </div>

        <h1 className="text-5xl md:text-7xl font-black tracking-tight">
          POLLA MUNDIALISTA HV 2026
        </h1>

        <p className="text-zinc-300 mt-5 text-xl">
          Predice, compite y demuestra quién sabe más de fútbol.
        </p>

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
  if (!registered) {
  return (
    <main className="min-h-screen relative overflow-hidden text-white flex items-center justify-center px-6">
      <div className="absolute inset-0">
        <img
          src="/fondo-estadio.jpg"
          alt="Fondo estadio"
          className="w-full h-full object-cover opacity-70"
        />
      </div>

      <div className="absolute inset-0 bg-black/55" />

      <div className="relative z-10 w-full max-w-xl bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 shadow-2xl">
        <div className="flex items-center justify-center gap-6 mb-8">
          <img
            src="/logo-mundial.jpg"
            alt="Logo Mundial"
            className="w-24 h-24 object-contain"
          />

          <img
            src="/hoja-verde-logo.jpg"
            alt="Logo Hoja Verde"
            className="w-24 h-24 rounded-full object-cover bg-white"
          />
        </div>

        <h1 className="text-4xl font-black text-center">
          Registro de participante
        </h1>

        <p className="text-zinc-300 text-center mt-3 mb-8">
          Ingresa tus datos para empezar tu predicción mundialista.
        </p>

        <div className="space-y-4">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Nombre completo"
            className="w-full rounded-xl bg-black/40 border border-white/20 px-4 py-3 outline-none focus:border-white"
          />

          <input
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Empresa o área"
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


  return (
    <main className="min-h-screen text-white relative overflow-hidden">
  <div className="absolute inset-0">
    <img
      src="/fondo-estadio.jpg"
      alt="Fondo"
      className="w-full h-full object-cover opacity-70"
    />
  </div>

  <div className="absolute inset-0 bg-black/40" />

  <div className="relative z-10">
      <div className="max-w-7xl mx-auto px-6 py-10">
        <div className="flex items-center gap-6 mb-6">
  <img
    src="/logo-mundial.jpg"
    alt="Mundial"
    className="w-24 h-24 object-contain"
  />

  <img
    src="/hoja-verde-logo.jpg"
    alt="Hoja Verde"
    className="w-20 h-20 rounded-full object-cover"
  />
</div>
        <h1 className="text-5xl font-black tracking-tight">
          POLLA MUNDIALISTA HV 2026
        </h1>

        <p className="text-zinc-400 mt-3 text-lg">
          Participante: {username} — {company}
        </p>

        <div className="mt-8 flex gap-3 overflow-x-auto pb-3">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => {
                setActiveTab(tab)
                if (tab === "Ranking") loadPredictions()
              }}
              className={`
                whitespace-nowrap px-5 py-3 rounded-xl font-bold transition
                ${
                  activeTab === tab
                    ? "bg-white text-black"
                    : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800"
                }
              `}
            >
              {tab}
            </button>
          ))}
        </div>

        {activeTab === "Grupos" && (
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {groups.map((group) => {
              const selected = predictions[group.id] || []

              return (
                <div
                  key={group.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6"
                >
                  <h2 className="text-2xl font-bold mb-4">Grupo {group.id}</h2>

                  <div className="space-y-3">
                    {group.teams.map((team) => {
                      const position = selected.indexOf(team)

                      return (
                        <button
                          key={`${group.id}-${team}`}
                          onClick={() => handleSelect(group.id, team)}
                          className={`
                            w-full text-left rounded-xl px-4 py-3 transition
                            ${
                              position === 0
                                ? "bg-green-600"
                                : position === 1
                                ? "bg-blue-600"
                                : position === 2
                                ? "bg-yellow-500 text-black"
                                : "bg-zinc-800 hover:bg-zinc-700"
                            }
                          `}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
  <div className="w-10 h-10 rounded-lg bg-zinc-700 flex items-center justify-center text-sm font-black">
  {
  team === "Estados Unidos"
    ? "USA"
    : team === "Corea del Sur"
    ? "KOR"
    : team === "Costa de Marfil"
    ? "CIV"
    : team === "Países Bajos"
    ? "NED"
    : team === "Arabia Saudita"
    ? "KSA"
    : team.slice(0, 3).toUpperCase()
}
  </div>

  <span className="font-bold">{team}</span>
</div>

                            {position !== -1 && (
                              <span className="font-bold">{position + 1}°</span>
                            )}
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

        {activeTab === "Especiales" && (
          <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
            <h2 className="text-4xl font-black mb-2">
              Predicciones especiales
            </h2>

            <p className="text-zinc-400 mb-8">
              MVP, goleador y mejor arquero.
            </p>

            <div className="grid md:grid-cols-3 gap-6">
              <input
                value={mvp}
                onChange={(e) => setMvp(e.target.value)}
                placeholder="MVP del Mundial"
                className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white"
              />

              <input
                value={bestGoalkeeper}
                onChange={(e) => setBestGoalkeeper(e.target.value)}
                placeholder="Mejor arquero"
                className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white"
              />

              <input
                value={topScorer}
                onChange={(e) => setTopScorer(e.target.value)}
                placeholder="Goleador"
                className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white"
              />
            </div>
          </div>
        )}

        {activeTab === "Ronda 32" && (
          <div className="mt-10 grid md:grid-cols-2 gap-6">
            {roundOf32.map((match, index) => (
              <div key={`r32-${index}`}>
                {renderMatch(
                  `Partido ${index + 1}`,
                  getTeamBySlot(match[0]),
                  getTeamBySlot(match[1]),
                  round32Winners[index],
                  (team) =>
                    setRound32Winners({
                      ...round32Winners,
                      [index]: team,
                    }),
                  "bg-purple-600"
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === "Octavos" && (
          <div className="mt-10 grid md:grid-cols-2 gap-6">
            {round16Matches.map((match, index) => (
              <div key={`octavos-${index}`}>
                {renderMatch(
                  `Octavo ${index + 1}`,
                  match[0] || `Ganador P${index * 2 + 1}`,
                  match[1] || `Ganador P${index * 2 + 2}`,
                  round16Winners[index],
                  (team) =>
                    setRound16Winners({
                      ...round16Winners,
                      [index]: team,
                    }),
                  "bg-pink-600"
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === "Cuartos" && (
          <div className="mt-10 grid md:grid-cols-2 gap-6">
            {quarterMatches.map((match, index) => (
              <div key={`cuartos-${index}`}>
                {renderMatch(
                  `Cuarto ${index + 1}`,
                  match[0] || `Ganador O${index * 2 + 1}`,
                  match[1] || `Ganador O${index * 2 + 2}`,
                  quarterWinners[index],
                  (team) =>
                    setQuarterWinners({
                      ...quarterWinners,
                      [index]: team,
                    }),
                  "bg-orange-600"
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === "Semis" && (
          <div className="mt-10 grid md:grid-cols-2 gap-6">
            {semiMatches.map((match, index) => (
              <div key={`semi-${index}`}>
                {renderMatch(
                  `Semifinal ${index + 1}`,
                  match[0] || `Ganador C${index * 2 + 1}`,
                  match[1] || `Ganador C${index * 2 + 2}`,
                  semiWinners[index],
                  (team) =>
                    setSemiWinners({
                      ...semiWinners,
                      [index]: team,
                    }),
                  "bg-red-600"
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === "Final" && (
          <div className="mt-10">
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                {renderMatch(
                  "Tercer puesto",
                  thirdPlaceMatch[0] || "Perdedor SF1",
                  thirdPlaceMatch[1] || "Perdedor SF2",
                  thirdPlaceWinner,
                  setThirdPlaceWinner,
                  "bg-cyan-600"
                )}
              </div>

              <div>
                {renderMatch(
                  "Final",
                  finalMatch[0] || "Ganador SF1",
                  finalMatch[1] || "Ganador SF2",
                  finalWinner,
                  setFinalWinner,
                  "bg-emerald-600"
                )}
              </div>
            </div>

            <div className="mt-10 flex justify-center">
              <button
                onClick={savePrediction}
                className="bg-white text-black px-8 py-4 rounded-2xl font-black text-lg hover:scale-105 transition"
              >
                Guardar predicción final 🔥
              </button>
            </div>
          </div>
        )}

        {activeTab === "Ranking" && (
          <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
            <h2 className="text-4xl font-black mb-8">Ranking</h2>

            <div className="space-y-4">
              {rankedPredictions.map((item, index) => (
                <div
                  key={item.id}
                  className="bg-zinc-800 rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div>
                    <p className="text-zinc-400 font-bold">#{index + 1}</p>
                    <h3 className="text-2xl font-black">{item.username}</h3>
                    <p className="text-zinc-400">
                      Campeón:{" "}
                      <span className="text-white">{item.champion}</span>
                    </p>
                  </div>

                  <div className="text-sm text-zinc-300">
                    <p>MVP: {item.mvp || "-"}</p>
                    <p>Arquero: {item.goalkeeper || "-"}</p>
                    <p>Goleador: {item.scorer || "-"}</p>
                  </div>

                  <div className="bg-white text-black rounded-xl px-5 py-3 font-black">
                    {calculatePoints(item)} pts
                  </div>
                </div>
              ))}

              {rankedPredictions.length === 0 && (
                <p className="text-zinc-400">
                  Todavía no hay predicciones guardadas.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === "Admin" && (
          <div className="mt-10 bg-zinc-900 border border-zinc-800 rounded-3xl p-8">
            <h2 className="text-4xl font-black mb-2">Panel Admin</h2>

            <p className="text-zinc-400 mb-8">
              Carga los resultados reales para calcular puntos.
            </p>

            {!adminUnlocked ? (
              <div className="max-w-md space-y-4">
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Clave admin"
                  className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white"
                />

                <button
                  onClick={unlockAdmin}
                  className="bg-white text-black px-6 py-3 rounded-xl font-black hover:scale-105 transition"
                >
                  Entrar como admin
                </button>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-6">
                <input
                  value={realChampion}
                  onChange={(e) => setRealChampion(e.target.value)}
                  placeholder="Campeón real"
                  className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white"
                />

                <input
                  value={realMvp}
                  onChange={(e) => setRealMvp(e.target.value)}
                  placeholder="MVP real"
                  className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white"
                />

                <input
                  value={realGoalkeeper}
                  onChange={(e) => setRealGoalkeeper(e.target.value)}
                  placeholder="Mejor arquero real"
                  className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white"
                />

                <input
                  value={realScorer}
                  onChange={(e) => setRealScorer(e.target.value)}
                  placeholder="Goleador real"
                  className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-3 outline-none focus:border-white"
                />

                <button
                  onClick={saveRealResults}
                  className="bg-white text-black px-6 py-3 rounded-xl font-black hover:scale-105 transition"
                >
                  Guardar resultados reales
                </button>
              </div>
            )}
          </div>
        )}

        {finalWinner && activeTab !== "Ranking" && (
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