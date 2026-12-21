// Native strike and fire-mission fields checked through 6e445fc1. The game
// defines no AP/HE selector for aircraft guns. Never infer one from damage.
const guns = {
  Twin: 'Twin nose heavy machine guns', Cannon40: '40 mm heavy machine cannon',
  Twin30: 'Twin 30 mm nose cannons', Rotary: 'Chin rotary gun',
  Rotary20: '20 mm chin rotary gun', Chin: 'Chin machine gun', Gatling: 'Forward Gatling',
  Door: 'Door guns', DoorLight: 'Door light machine gun', Gun: 'Guns',
  Pods: 'Rocket pods', Launcher: 'Light rocket launchers', BombBay: 'Bomb bay'
}

// Station, display name, singular and plural clip suffixes, ammunition label.
// Only fixed single-shot weapons get a pre-dispatch quantity.
const orbital = new Map([
  ['cannon',    ['Main', 'Main gun', 'Heavy', 'Heavies', 'heavy shell', 1]],
  ['mega',      ['Mega', 'Mega orbital cannon', 'Colossal', 'Colossals', 'colossal shell', 1]],
  ['artillery', ['Arty', 'Orbital artillery', 'Shell', 'Shells', 'shell']],
  ['he',        ['Battery', 'Turret battery', 'High', 'Highs', 'high explosive shell']],
  ['barrage',   ['Barrage', 'Walking barrage', 'Shell', 'Shells', 'shell']],
  ['lance',     ['Lance', 'Precision lance', 'Penetrator', 'Penetrators', 'penetrator', 1]],
  ['smoke',     ['Battery', 'Turret battery', 'Smoke', 'Smokes', 'smoke canister']],
  ['illum',     ['Battery', 'Turret battery', 'Flare', 'Flares', 'parachute flare']]
])
const fullTakes = { cannon:1, mega:1, artillery:12, he:12, barrage:16, lance:1, smoke:4, illum:1 }

// Quantities are spoken as numbers, separate from the coordinate digit bank.
export function quantity(station, n) {
  const parts = []
  function add(value) {
    if (value >= 1000) {
      add(Math.floor(value / 1000))
      parts.push('Thousand')
      value %= 1000
    }
    if (value >= 100) {
      parts.push(Math.floor(value / 100), 'Hundred')
      value %= 100
    }
    if (value >= 20) {
      parts.push(value - value % 10)
      value %= 10
    }
    if (value || !parts.length) parts.push(value)
  }
  if (Number.isSafeInteger(n) && n >= 0) add(n)
  return parts.map(k => station + 'Count' + k)
}

export function shipReport(kind, fired) {
  const profile = orbital.get(kind)
  if (!profile) return null
  const [gun, label, single, plural, ammo, fixed] = profile
  const n = fired ?? fixed
  if (!Number.isSafeInteger(n) || n < 1) return null
  const take = kind === 'smoke' || kind === 'illum' ? single : gun
  return {
    text: label + ' · ' + n + ' ' + ammo + (n === 1 ? '' : 's'),
    clips: n <= fullTakes[kind] ? ['shipSpent' + take + n] :
      ['shipLoad' + gun, ...quantity('ship', n), 'shipLoad' + (n === 1 ? single : plural)]
  }
}

export function fittedGun(g, s) {
  // The current game keeps the refit on each aircraft. A stock tail can fly alongside
  // a refitted one. Older builds store a single loadout per craft type.
  const fit = s.tail?.loadout ?? g.campaign.ship.craft?.fleet?.[s.craft]?.loadout
  if (s.AC?.heavy || s.AC?.gun?.heavy === 'cannon') return 'Cannon40'
  if (s.AC?.gun?.heavy === 'hmg') return 'Twin'
  if (s.craft === 'gunship' && fit?.weapons === 'cannons') return 'Twin30'
  if (s.st?.lightChinGun) return 'Rotary20'
  if (s.st?.chinGun) return 'Rotary'
  if (s.st?.murdaMg) return 'Chin'
  if (s.st?.opossumGatling) return 'Gatling'
  return 'Gun'
}

export function pilotReport(weapon, n, type = 'Round') {
  const clips = ['pilotLoad' + weapon]
  let text = guns[weapon]
  if (n === 0) return { text: text + ' · no rounds fired', clips: [...clips, 'pilotLoadDry'] }
  if (Number.isSafeInteger(n) && n > 0) {
    const plural = n === 1 ? '' : 's'
    const unit = type === 'Cluster' ? 'cluster bomb' : type.toLowerCase()
    text += ' · ' + n + ' ' + unit + plural
    const remainder = n % 100
    if (type === 'Round' && (n < 100 || remainder > 1)) {
      if (n >= 100) clips.push(...quantity('pilot', n - remainder))
      clips.push('pilotSpent' + remainder)
    } else clips.push(...quantity('pilot', n), 'pilotLoad' + type + plural)
  }
  return { text, clips }
}

// Snapshot the fitted hardware at launch. The player can still switch the
// fire mode in flight. Only use live expenditure, never nominal belt size.
export function trackAircraft(g, s) {
  const gun = fittedGun(g, s)
  const pod = s.st?.murdaRockets ? 'Launcher' : 'Pods'
  const magazine = s.tail?.base && s.AC?.ammo ? s.tail : s.mag
  let prevRockets = magazine?.rk, timer = s.rocketT, rockets = 0
  let bombs = 0, clusters = 0, left = s.bombsLeft, cluster = s.cluster
  function sample() {
    // On unmetered strafing runs the native launcher only resets its
    // countdown upwards on a rocket release, at most once per sim step.
    if (Number.isFinite(prevRockets)) {
      rockets += Math.max(0, prevRockets - magazine.rk)
      prevRockets = magazine.rk
    } else if (s.kind === 'strafe' && s.rocketT > timer) rockets++
    timer = s.rocketT
    if (s.kind === 'bomb') {
      // Switching payload converts remaining capacity. It spends no bombs.
      if (cluster !== s.cluster) left = Math.max(1, Math.round(left * (s.cluster ? 2.4 : 1/2.4)))
      const spent = Math.max(0, left - s.bombsLeft)
      if (s.cluster) clusters += spent
      else bombs += spent
      left = s.bombsLeft
      cluster = s.cluster
    }
  }
  function selected() {
    if (s.kind === 'bomb') return pilotReport('BombBay')
    if (s.weapon === 'rockets') return pilotReport(pod)
    const current = pilotReport(gun)
    if (!s.weapon && s.st?.rockets) {
      current.text += ' + ' + guns[pod]
      current.clips.push('pilotLoad' + pod)
    }
    return current
  }
  function spent() {
    const result = []
    // Gunships expose one counter for the whole run, including the 30 mm refit.
    if (s.rounds > 0) result.push(pilotReport(gun, s.rounds))
    if (rockets > 0) result.push(pilotReport(pod, rockets, 'Rocket'))
    if (bombs > 0) result.push(pilotReport('BombBay', bombs, 'Bomb'))
    if (clusters > 0) result.push(pilotReport('BombBay', clusters, 'Cluster'))
    return result
  }
  return { selected, sample, spent }
}

// Passive reports for player orders. Never call the planner or read cas.P.
// A grouped artillery command creates one fire mission per participating gun.
export function manualReports(announce, craftDefs) {
  const flights = new Map()
  const done = new WeakSet()
  return function update(g, rows, own, enabled) {
    if (own) done.add(own)
    if (!enabled) {
      flights.clear()
      for (const row of rows) if (row.state !== 'queued') done.add(row)
      return
    }
    const groups = new Map()
    for (const row of rows) {
      if (done.has(row)) continue
      const { fm, strike, kes } = row
      if (fm && orbital.has(fm.kind)) {
        const key = fm.volley ? fm.G : fm
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(row)
      } else if (row.state === 'flying' && !flights.has(row)) {
        if (strike && ['strafe','bomb'].includes(strike.kind)) {
          flights.set(row, trackAircraft(g, strike))
        } else if (kes && !kes.done && g.ship?.mission === kes) {
          const craft = globalThis.__sys?.get?.('craft')
          const fleet = g.campaign.ship.craft
          const kind = fleet?.acting || fleet?.primary || 'kestrel'
          const kit = fleet?.fleet?.[kind]?.loadout?.weapons
          // The built-in starboard LMG remains with rockets or no kit. A
          // paired door-gun kit replaces it, including on a spare Kestrel.
          const pintle = craftDefs?.[kind]?.builtin?.includes('pintleMg')
          const light = kit === 'doorLmg' || (pintle && kit !== 'doorGuns' && kit !== 'full')
          flights.set(row, { craft, initial: craft?.doorShots || 0, light, rockets: 0, timer: 0 })
        }
      }
    }
    for (const group of groups.values()) {
      if (group.some(({fm}) => fm.rounds?.some(r => !r.fired) && fm.state !== 'aborted')) continue
      const count = group.reduce((n, {fm}) => n + (fm.rounds?.filter(r => r.fired).length || 0), 0)
      group.forEach(row => done.add(row))
      const report = shipReport(group[0].fm.kind, count)
      if (report) announce(g.campaign.ship.name || 'Bulwark', report)
    }
    for (const [row, meter] of flights) {
      const { strike: s, kes } = row
      if (s) {
        meter.sample()
        if (!s.aborted && !['falling','egress','done'].includes(s.phase) && rows.includes(row)) continue
        if (s.hp > 0 && s.phase !== 'falling') {
          for (const report of meter.spent()) announce(s.tail?.name || s.craft, report)
        }
      } else if (kes) {
        if (kes.weapon === 'rockets' && kes.rt > meter.timer) meter.rockets++
        meter.timer = kes.rt
        if (!kes.done && !kes.exited && g.ship?.mission === kes && rows.includes(row)) continue
        const shots = (meter.craft?.doorShots || 0) - meter.initial
        if (shots > 0) announce('Dropship', pilotReport(meter.light ? 'DoorLight' : 'Door', shots))
        if (meter.rockets > 0) announce('Dropship', pilotReport('Pods', meter.rockets, 'Rocket'))
      }
      flights.delete(row)
      done.add(row)
    }
  }
}
