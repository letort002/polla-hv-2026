const fs = require('fs')
let p = fs.readFileSync('app/page.tsx', 'utf8')

// 1. Tabs
p = p.replace(
  'const tabs = ["Grupos", "Especiales", "Ronda 32", "Octavos", "Cuartos", "Semis", "Final", "Ranking", "Admin"]',
  `const TABS_LIBRE   = ["Grupos", "Especiales", "Ronda 32", "Octavos", "Cuartos", "Semis", "Final", "Ranking", "Admin"]
const TABS_CERRADA = ["Grupos", "Predicciones", "Ranking", "Admin"]`
)

// 2. Estado pollaCerrada y expandedUser
p = p.replace(
  `  const [activeTab,    setActiveTab]     = useState("Grupos")
  const [groupsView,   setGroupsView]   = useState<"predicciones"|"clasificacion">("predicciones")`,
  `  const [activeTab,    setActiveTab]     = useState("Grupos")
  const [groupsView,   setGroupsView]   = useState<"predicciones"|"clasificacion">("predicciones")
  const [pollaCerrada,  setPollaCerrada]  = useState(false)
  const [expandedUser,  setExpandedUser]  = useState<number | null>(null)`
)

// 3. Funcion checkPollaCerrada
p = p.replace(
  '  useEffect(() => {',
  `  const checkPollaCerrada = async (user: string) => {
    const { data } = await supabase.from("predictions").select("id").eq("username", user).maybeSingle()
    if (data) { setPollaCerrada(true); setGroupsView("clasificacion"); setActiveTab("Ranking") }
  }

  useEffect(() => {`
)

// 4. Llamar checkPollaCerrada en useEffect
p = p.replace(
  `    if (u) { setUsername(u); setCompany(u); setRegistered(true); setShowIntro(false) }`,
  `    if (u) { setUsername(u); setCompany(u); setRegistered(true); setShowIntro(false); checkPollaCerrada(u) }`
)

// Alternativa si la linea anterior no matchea
p = p.replace(
  `    if (u && c) { setUsername(u); setCompany(c); setRegistered(true); setShowIntro(false) }`,
  `    if (u && c) { setUsername(u); setCompany(c); setRegistered(true); setShowIntro(false); checkPollaCerrada(u) }`
)

// 5. Bloquear updates en savePrediction - solo permitir insert
p = p.replace(
  `    let error
    if (ex) { ;({ error } = await supabase.from("predictions").update(payload).eq("id", ex.id)) }
    else    { ;({ error } = await supabase.from("predictions").insert({ username, ...payload, pagado: false })) }`,
  `    if (ex) { alert("Ya tienes una prediccion guardada. No se puede modificar."); return }
    let error
    ;({ error } = await supabase.from("predictions").insert({ username, ...payload, pagado: false }))`
)

// 6. Activar pollaCerrada al guardar
p = p.replace(
  `    alert(ex ? "Predicción actualizada ✅" : "Predicción guardada 🔥")
    loadPredictions(); setActiveTab("Ranking")`,
  `    setPollaCerrada(true); setGroupsView("clasificacion")
    alert("Prediccion guardada - tu polla esta cerrada!")
    loadPredictions(); setActiveTab("Ranking")`
)

// 7. currentTabs antes del return principal
p = p.replace(
  '  // ─── PANTALLAS ────────────────────────────────────────────────────────────',
  `  const currentTabs = pollaCerrada ? TABS_CERRADA : TABS_LIBRE

  // ─── PANTALLAS ────────────────────────────────────────────────────────────`
)

// 8. Usar currentTabs en navegacion
p = p.replace(
  '          {tabs.map(tab => (',
  '          {(pollaCerrada ? TABS_CERRADA : TABS_LIBRE).map(tab => ('
)

// 9. Banner polla cerrada
p = p.replace(
  '        <div className="mt-8 flex gap-3 overflow-x-auto pb-3">',
  `        {pollaCerrada && (
          <div className="mt-6 bg-green-600/20 border border-green-500/40 rounded-2xl px-6 py-4 flex items-center gap-3">
            <span className="text-2xl">🔒</span>
            <div>
              <p className="font-black text-green-400">Tu polla esta cerrada</p>
              <p className="text-zinc-400 text-sm">Ya no puedes modificar tus predicciones.</p>
            </div>
          </div>
        )}

        <div className="mt-6 flex gap-3 overflow-x-auto pb-3">`
)

// 10. Boton guardar
p = p.replace(
  '              Guardar predicción final 🔥',
  '              🔒 Cerrar y guardar mi polla'
)

// 11. Cerrar sesion reset pollaCerrada
p = p.replace(
  `    setUsername(""); setCompany(""); setRegistered(false); setShowIntro(true)`,
  `    setUsername(""); setCompany(""); setRegistered(false); setShowIntro(true); setPollaCerrada(false)`
)

// 12. Tab Predicciones antes del Ranking
p = p.replace(
  `        {/* ── RANKING ──`,
  `        {/* PREDICCIONES DE TODOS */}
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

        {/* ── RANKING ──`
)

fs.writeFileSync('app/page.tsx', p)
console.log('OK - bloqueo HV aplicado')
