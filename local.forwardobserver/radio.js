import { manualReports, shipReport, trackAircraft } from './ordnance.js'
import { makeSheet } from './sheet.js'

// All positions and headings use the game's local map and CAS planner conventions.
const bearing = radians => (Math.round(radians * 180 / Math.PI) % 360 + 360) % 360
const heading = radians => String(bearing(radians)).padStart(3, '0') + '°'
const grid = p => Math.round(p.x) + ' / ' + Math.round(p.z)
// The player can also name a ship WATCHDOG. Keep its station distinct.
const watch = Symbol('WATCHDOG')
const callsign = speaker => speaker === watch ? watch.description : speaker

// Local X/Z in tens of metres. Capture both axes together, including signs.
// These values are only for speech and never go back into the planner.
export function opening(air, p) {
  const axes = [p.x, p.z].map(v => {
    const n = Math.round(Math.abs(v) / 10)
    return (v < 0 && n ? '-' : '') + String(n).padStart(2, '0')
  })
  const clips = [{
    clip: air ? 'airGrid' : 'orbGridCall', gap: 36,
    text: 'Rough grid ' + axes.join(' / ') + ' (10 m).'
  }]
  for (const axis of axes) {
    if (axis.startsWith('-')) clips.push({ clip: 'gridMinus', gap: 12 })
    const digits = axis.replace('-', '')
    for (const c of digits.slice(0, -2)) clips.push({ clip: 'grid' + c, gap: 10 })
    clips.push({ clip: 'grid' + digits.slice(-2), gap: 120 })
  }
  clips.push({ clip: 'dataIn', text: 'AFATDS inbound.', gap: 165 })
  return clips
}

function data(g, lock) {
  const { plan, u } = lock
  const p = plan.target
  const elevation = Math.round(g.groundY?.(p.x, p.z) || 0)
  const height = elevation + ' m'
  const range = a => Math.hypot(a.pos.x - p.x, a.pos.z - p.z)
  let friend = u
  for (const group of [g.squad, g.units, g.vehicles]) {
    for (const a of group || []) {
      if (a.side === 'friendly' && a.pos && !a.dead && !a.civilian && !a.extracted &&
          !a.away && !a.boarded && !a.removed && range(a) < range(friend)) friend = a
    }
  }
  const metres = Math.max(35, Math.min(150, Math.round(range(friend) / 5) * 5))
  const relative = heading(Math.atan2(friend.pos.x - p.x, friend.pos.z - p.z))
  const friendly = metres + ' m at ' + relative
  const air = plan.weapon === 'gun'
  const hdg = heading(plan.heading)
  const ip = { x: p.x - 300 * Math.sin(plan.heading), z: p.z - 300 * Math.cos(plan.heading) }
  const lines = air ? [
    ['IP', 'Anvil  ·  ' + grid(ip)], ['Heading', hdg], ['Distance', '300 m'],
    ['Elevation', height], ['Target', 'Hostile infantry group'], ['Grid X / Z', grid(p)],
    ['Mark', 'LD-1 laser'], ['Friendlies', friendly], ['Egress', 'Straight ahead  ·  ' + hdg]
  ] : [
    ['Observer', callsign(watch)], ['Mission', 'Fire for effect'], ['Grid X / Z', grid(p)],
    ['Elevation', height], ['Target', 'Hostile vehicle'], ['Weapon', orbitalLoad(lock)?.text || plan.weapon],
    ['Mark', 'LD-1 laser'], ['Friendlies', friendly], ['Control', 'At my command']
  ]
  return { lines, height, position: grid(p),
    coordinates: [Math.round(p.x), Math.round(p.z), elevation] }
}

function orbitalLoad(lock) {
  const fm = lock.row?.fm
  return fm ? shipReport(fm.kind, fm.rounds?.length) : shipReport(lock.plan.weapon)
}

// A three-voice cycle and a two-pronunciation cycle give every observer
// both deliveries. Use the same pronunciation for both sides of one call.
const observers = ['', 'w2_', 'w3_']
export function performanceFor(bank, prefix) {
  const counts = new Map()
  return (name, gap, exchange, isObserver) => {
    const count = counts.get(name) || 0
    counts.set(name, count + 1)
    const base = (isObserver ? observers[exchange % observers.length] : '') + name
    const variant = /^(dataIn|airAck|orbAck)$/.test(name) ? exchange : count
    const alternate = variant % 2 && bank[prefix + base + 'B']
    const clip = base + (alternate ? 'B' : '')
    const digit = /^(pilot|ship)\d$/.test(name)
    const pause = gap ?? (/^(pilot|ship)Count/.test(name) ? 12 :
      /^(pilot|ship)(Grid|Elevation)$/.test(name) ? 36 :
      /^(airAck|orbAck|correct|contact)$/.test(name) ? 135 : 74)
    // Run digits together, settling slightly on the end of each coordinate.
    // Repeated values have different emphasis without sampling the game RNG.
    const rate = digit ? (pause > 100 ? .981 : 1.034) + [.005,-.012,.015,-.006][count%4] :
      [1,1.012,.992,1.007][count%4]
    return { clip, rate, pause }
  }
}

export async function makeRadio(api) {
  const bank = await (await fetch(api.url + 'sfx/voice/observer/manifest.json')).json()
  const delivery = performanceFor(bank, api.id + ':')
  const craftDefs = api.getTable('CRAFT')
  const sheet = makeSheet()
  const queue = []
  const pending = []
  let manual, mission, busyUntil = 0, nextExchange = 0
  function reset() {
    sheet.hide()
    mission = null
    pending.length = 0
    manual = manualReports((asset, report) => pending.push({ asset, report }), craftDefs)
    queue.length = 0
    busyUntil = 0
  }
  reset()
  function say(who, clip, text) { queue.push({ who, clip, text }) }
  function report(packet) {
    if (!packet) return
    packet.clips.forEach((clip, i) => say(mission.asset, clip, i ? null : packet.text))
  }
  function expenditure() {
    const reports = mission.meter.spent()
    for (const packet of reports) report(packet)
    if (reports.length) mission.total = reports.map(p => p.text).join(' / ')
    else if (!mission.lock.row.strike.aborted && mission.lock.row.strike.weapon === 'gun') {
      say(mission.asset, 'pilotLoadDry', 'No rounds fired.')
    }
  }

  // Snapshot once at readback so a moving target cannot change a digit
  // halfway through a coordinate. The laser itself continues to track.
  function readback(d) {
    const speaker = mission.air ? 'pilot' : 'ship'
    const clips = []
    for (const [axis, n] of d.coordinates.entries()) {
      if (axis === 2) clips.push({ clip: speaker + 'Elevation' })
      for (const c of String(n)) clips.push({ clip: speaker + (c === '-' ? 'Minus' : c), gap: 8 })
      clips[clips.length - 1].gap = [140, 165, 130][axis]
    }
    queue.unshift(...clips)
    return speaker + 'Grid'
  }

  function start(lock, asset) {
    const air = lock.plan.weapon === 'gun'
    if (mission?.passive) queue.length = 0
    mission = { lock, air, asset, exchange: nextExchange, log: [], until: Infinity }
    for (const part of opening(air, lock.plan.target)) queue.push({ who: watch, ...part })
    say(asset, air ? 'airAck' : 'orbAck', 'Watchdog, AFATDS received.')
    say(asset, readback, d => 'Copy ' + d.position + ', elevation ' + d.height + '.')
    say(asset, air ? 'airRead' : 'orbRead', air ? 'Infantry. Laser. Copy friendlies. Straight off.' : 'Vehicle.')
    if (air) {
      // The native launch selects the aircraft after the initial call.
      queue.push({ who: asset, load: true })
    } else {
      report(orbitalLoad(lock))
      say(asset, 'shipLoadControl', 'At your command, out.')
    }
    say(watch, air ? 'correct' : 'fireOrder', air ? 'Readback correct. Continue.' : 'Correct. Fire, over.')
    if (air) say(asset, 'airIn', 'Inbound.')
  }

  function cancelled(reason, unable = false) {
    if (!mission || mission.ended) return
    const { air, asset, lock } = mission
    queue.length = 0
    if (unable) {
      say(asset, air ? 'airNo' : 'orbNo', reason)
    } else if (!lock.row && air) {
      say(watch, 'cancel', reason)
    } else {
      say(watch, air ? 'airStop' : 'orbStop', (air ? 'Abort. ' : 'Check fire. ') + reason)
      say(asset, air ? 'abort' : 'check', air ? 'Roger, breaking off.' : 'Check fire, out.')
      if (air && mission.meter) expenditure()
    }
    mission.ended = true
  }

  function sent(g) {
    mission.game = g
    if (mission.air) mission.meter = trackAircraft(g, mission.lock.row.strike)
    else say(mission.asset, 'fireOut', 'Fire, out.')
  }

  // Only credit the marked unit to this sortie or shell. A casualty elsewhere
  // in the group, a downed unit or a kill by another shooter isn't confirmation.
  api.on('unitKilled', (unit, from, g) => {
    if (!mission?.lock || mission.ended || mission.game !== g || unit !== mission.lock.t) return
    const { lock, air, impact } = mission
    if (air) {
      const strike = lock.row?.strike
      if (from && from === strike?.shooter) lock.destroyed = true
      return
    }
    // A vehicle killed by blast damage may pass a null attacker.
    // The engine records the blast source before applying either damage pulse.
    if (!impact || impact.time !== g.time) return
    const blast = g.lastBlast
    const inBlast = unit.isVehicle && g._blastD > 0 && blast?.t === impact.time
    const source = from ?? (inBlast ? blast.by : null)
    if (source?.isOrbital && source.pos && source.pos.x === impact.x && source.pos.z === impact.z) {
      lock.destroyed = true
    }
  })

  // Only the specific mission handed back by cas.send can drive replies.
  api.on('orbitalRound', (g, fm) => {
    if (!fm || mission?.lock?.row?.fm !== fm || mission.ended || mission.shot) return
    mission.shot = true
    const actual = orbitalLoad(mission.lock)
    if (actual?.text !== shipReport(mission.lock.plan.weapon)?.text) report(actual)
    say(mission.asset, 'shot', 'Shot, over.')
    say(watch, 'shotOut', 'Shot, out.')
  })
  api.on('orbitalImpact', (g, x, z, fm) => {
    if (!fm || mission?.lock?.row?.fm !== fm || mission.ended) return
    // The event precedes damage. Wait until the next update for unitKilled.
    mission.impact = { x, z, time: g.time }
  })

  function finishImpact() {
    say(mission.asset, 'splash', 'Splash, over.')
    if (mission.lock.destroyed) {
      say(watch, 'splashDestroyed', 'Splash, out. Target destroyed. End of mission, over.')
    } else say(watch, 'splashOut', 'Splash, out. End of mission, over.')
    say(mission.asset, 'end', 'End of mission, out.')
    mission.ended = true
  }

  function flight() {
    const { lock, asset } = mission
    const s = lock.row?.strike
    if (!s) return
    mission.meter.sample()
    if (lock.destroyed) {
      queue.length = 0
      say(watch, 'destroyed', 'Target destroyed.')
      expenditure()
      say(asset, 'off', 'Off target. Returning to base.')
      mission.ended = true
    } else if (s.phase === 'falling' || s.hp <= 0) {
      queue.length = 0
      say(watch, 'cancel', 'Aircraft lost. Cancel request.')
      mission.ended = true
    } else if (s.aborted || lock.row.state === 'aborted') cancelled('Recalled.')
    else if (s.phase === 'ingress' && !mission.contact) {
      mission.contact = true
      say(asset, 'contact', 'Spot. In from the gate.')
      say(watch, 'clear', 'Cleared hot.')
    } else if (s.phase === 'run' && !mission.hot) {
      mission.hot = true
      say(asset, 'hot', 'In hot.')
    } else if (s.phase === 'egress' || s.phase === 'done') {
      expenditure()
      say(asset, 'off', 'Off target. Returning to base.')
      mission.ended = true
    }
  }

  function update(g, rows, listening) {
    manual(g, rows, mission?.lock?.row, listening)
    if (!listening) pending.length = 0
    if (!mission && pending.length) {
      const { asset, report: packet } = pending.shift()
      mission = { asset, passive: true, ended: true, log: [], until: Infinity, exchange: 0 }
      report(packet)
    }
    if (!mission) return
    if (!mission.ended && mission.impact) finishImpact()
    if (!mission.ended && mission.air) flight()
    if (!mission.ended && mission.lock.row?.fm?.state === 'aborted') cancelled('Mission cancelled.')
    const now = performance.now()
    if (now < busyUntil) return
    if (!queue.length) {
      if (mission.ended && mission.until === Infinity) mission.until = now + 2400
      if (now > mission.until) {
        mission = null
        sheet.hide()
      }
      return
    }
    if (queue[0].load) {
      queue.shift()
      const { text, clips } = mission.meter.selected()
      queue.unshift(...clips.map((clip,i) => ({who: mission.asset, clip, text: i ? null : text})))
    }
    const { who, clip, text, gap } = queue.shift()
    const d = typeof clip === 'function' ? data(g, mission.lock) : null
    const name = typeof clip === 'function' ? clip(d) : clip
    // Refused air requests can be cancelled before the opening is played.
    if (name === 'airGrid' || name === 'orbGridCall') nextExchange++
    const take = delivery(name, gap, mission.exchange, who === watch)
    const key = api.id + ':' + take.clip
    if (text) {
      const line = typeof text === 'function' ? text(d) : text
      mission.log.push({ who, line })
      api.log(callsign(who), line)
    }
    api.playSound(key, { vol: 1, rate: take.rate })
    // Speech plays in real time even at accelerated simulation speed.
    busyUntil = now + bank[key].ms / take.rate + take.pause
  }

  function hud(ctx, g) {
    if (!mission || !ctx.canvas) return
    const { air, asset, log, lock } = mission
    const width = 340, height = mission.passive ? 65 : air ? 292 : 268
    ctx = sheet.begin(ctx, height)
    ctx.fillStyle = 'rgba(8,18,25,.92)'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#15343c'
    ctx.fillRect(0, 0, width, 34)
    ctx.fillStyle = '#6edacb'
    ctx.fillRect(0, 0, 3, height)
    for (const x of [319, 324]) {
      for (const y of [11, 16, 21]) ctx.fillRect(x, y, 2, 2)
    }
    ctx.font = 'bold 12px monospace'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    if (mission.passive) {
      ctx.fillText('SUPPORT  /  ' + asset.toUpperCase(), 14, 18, 295)
      ctx.fillStyle = '#f0f5f7'
      ctx.fillText(log[0]?.line || '', 14, 43, 312)
      ctx.restore()
      return
    }
    ctx.fillText((air ? 'AIR' : 'ORBITAL') + '  /  AFATDS 9-LINE   ' + asset.toUpperCase(), 14, 18, 295)
    ctx.font = '12px monospace'
    const d = data(g, lock)
    d.lines.forEach(([name, value], i) => {
      const y = 42 + i * 18
      ctx.fillStyle = '#a9bac7'
      ctx.fillText((i + 1) + '  ' + name, 14, y)
      ctx.fillStyle = '#f0f5f7'
      ctx.fillText(value, 139, y, 188)
    })
    if (air && mission.meter) {
      ctx.fillStyle = '#6edacb'
      ctx.fillText(mission.total || mission.meter.selected().text, 14, 210, 312)
    }
    ctx.fillStyle = '#29404d'
    ctx.fillRect(14, height - 66, 312, 1)
    log.slice(-2).forEach(({who,line},i) => {
      ctx.fillStyle = who === watch ? '#ffc477' : '#8adbd4'
      ctx.fillText(callsign(who), 14, height - 46 + i*23, 80)
      ctx.fillStyle = '#f0f5f7'
      ctx.fillText(line, 104, height - 46 + i*23, 222)
    })
    ctx.restore()
  }

  return { start, reset, cancelled, sent, update, hud,
    ready: () => !queue.length && performance.now() >= busyUntil }
}
