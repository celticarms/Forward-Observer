// LD-1. All gameplay content requires script consent, including the armoury entry.
import { makeRadio } from './radio.js'

const RANGE = 150
const LOCK = 3
const INTERVAL = 60
const GROUP_RADIUS = 12
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const point = p => ({ x: p.x, z: p.z })
const onMap = u => u?.pos && Number.isFinite(u.pos.x) && Number.isFinite(u.pos.z) &&
  !u.dead && !u.removed && !u.extracted && !u.away && !u.boarded && !u.transit && !u.inbound

function canObserve(u, key) {
  return onMap(u) && u.side === 'friendly' && u.role === 'recon' &&
    u.weaponKey === key && !u.sidearm && u.roe === 'free' &&
    u.alive && !u.downed && !u.indoors && !u.mounted && !u.carriedBy && !u.inCraft &&
    !u.carrying && !u.crate && !u._haul && !u.order?.carry
}

// Private squad scheduler fields in 0f1964a3. Delay only this observer's next
// job check. Never change mode, schedules, player orders or combat responses.
const jobs = new Set(['build', 'explore', 'mine', 'repair', 'salvage', 'gather',
  'scavenge', 'lootBody', 'medTreat', 'staff', 'escort'])
function holdJobs(lock, now) {
  const { u } = lock
  const order = u.order
  // Placement, buddy assignments and resumed work can bypass the normal timer.
  if (order && jobs.has(order.type) &&
      (order === u._jobOrder || order.auto === true || order.selfLoot)) {
    u.order = u.path = null
    u._job = u._jobOrder = null
    u._resume = null
  }
  // A short delay also expires if the engine disables the mod unexpectedly.
  if (lock.jobUntil == null || u._jobT !== lock.jobUntil) lock.previousJobT = u._jobT
  lock.jobUntil = Math.max(lock.previousJobT || 0, now + .5)
  u._jobT = lock.jobUntil
}

function visible(g, u, t) {
  return onMap(t) && t.side === 'hostile' && t.alive && !t.downed && !t.wrecked &&
    !t.neutral && !t.civilian && !t.calm && !t.indoors && !t.mounted && !t.structure &&
    !t.isDrone && !t.isAir && !t.pooled && !t.consumed && distance(u.pos, t.pos) <= RANGE &&
    g.nav.los(u.pos.x, u.pos.z, t.pos.x, t.pos.z)
}

// The native planner only warns. Veto the request and include bystanders,
// downed allies and nearby buildings that aren't all in the planner's list.
function clear(g, cas, plan) {
  const shape = cas.geom(g, plan)
  if (!shape || cas.dangerClose(g, shape).length) return false
  const radius = plan.weapon === 'gun' ? 50 : 35
  for (const list of [g.squad, g.units, g.vehicles, g.drones, g.fob.structures]) {
    for (const u of list || []) {
      if (u?.side === 'hostile' && !u.civilian && !u.neutral && !u.calm) continue
      const p = u?.pos || u
      if (p && !u.dead && !u.extracted && !u.away && !u.removed && !u.wrecked &&
          distance(p, plan.target) < radius) return false
    }
  }
  return true
}

// A strafe uses the fitted fuel cost. Aircraft based on this planet can fly
// from local stores even when the ship is empty or out of range.
function hasFlightSupply(g, tail, flightDeck) {
  const { ship } = g.campaign
  const craft = globalThis.__sys.get('craft')
  if (craft?.game !== g || typeof craft.fuel !== 'function') return false
  const fuel = craft.fuel(tail)
  const cost = Math.max(1, Math.round(fuel) - (flightDeck && !tail.base ? 1 : 0))
  if (!tail.base) return ship.supply >= cost
  if (tail.base === g.site.id) return g.fob.supply >= cost
  const base = g.planet?.sites?.find(s => s.id === tail.base)
  if (!base) return true // Leave unlisted base stocks to the planner.
  return (base.outpost && ['outpost', 'route'].includes(base.mode)
    ? base.outpost.stock : base.state?.supply) >= cost
}

// The native picker can recruit a replacement just by listing aircraft.
// Give it a view containing only crewed tails. It still evaluates the fitted
// hull, weapon, range and airbase rules, in the player's wing order.
function gunAircraft(g, cas, plan) {
  const { campaign, site } = g
  const { ship } = campaign
  const { craft } = ship
  if (!craft?.wing?.length || !craft.pilots?.length) return
  const orbit = site.orbitSite?.kind
  if (site.type === 'cave' || orbit === 'asteroid') return
  if (!g.ddColony?.live && (site.protected || site.type === 'dodecaColony' || orbit === 'dodeca')) return
  const deck = Object.values(ship.hub?.slots || {}).some(s => s?.type === 'flightDeck' && s.state === 'built')
  const wing = craft.wing.filter(t => {
    if (t.status !== 'ready' || !t.pilot || !(t.hp > 0)) return false
    const pilot = craft.pilots.find(p => p.id === t.pilot)
    if (pilot?.status !== 'ready') return false
    const soldier = pilot.from === 'squad' && g.squad.find(u => u.id === pilot.uid)
    return !soldier || (soldier.extracted && !soldier.dead && !g.medbay?.includes(soldier))
  })
  if (!wing.length) return
  const view = { ...campaign, ship: { ...ship, craft: { ...craft, wing } } }
  const tail = wing.find(t => cas.pickTail(view, { ...plan, tail: t.id }) === t && hasFlightSupply(g, t, deck))
  if (tail && !cas.band?.({ ...plan, tail: tail.id })?.grounded) return tail
}

function choose(g, cas, u, contacts) {
  const vehicles = contacts.filter(t => t.isVehicle)
  const troops = contacts.filter(t => !t.isVehicle)
  for (const weapon of ['cannon', 'gun']) {
    const plan = { weapon, mode: 'point', heading: null, alt: null, radius: 34,
      tail: null, target: null, artyGroup: false, msg: '' }
    if (weapon === 'cannon') {
      if (!vehicles.length || cas.etaGuess(g, plan) == null) continue
    } else if (troops.length < 3) continue
    for (const t of weapon === 'cannon' ? vehicles : troops) {
      if (weapon === 'gun') {
        let count = 0
        for (const other of troops) {
          if (distance(t.pos, other.pos) <= GROUP_RADIUS && ++count === 3) break
        }
        if (count < 3) continue
      }
      plan.target = point(t.pos)
      // Fly across the observer's field of view, avoiding a run along the sight line.
      const cross = Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z) + Math.PI / 2
      plan.heading = Math.round(cross / (Math.PI / 4)) * Math.PI / 4
      if (!clear(g, cas, plan)) continue
      if (weapon === 'gun' && !gunAircraft(g, cas, plan)) return
      return { u, t, plan, anchor: point(u.pos), since: g.time }
    }
  }
}

// Private in 0f1964a3. Use the same short-lived plan swap as the game's
// casSend handler. Never edit the player's draft or leave a delayed request.
function dispatch(g, cas, plan) {
  const draft = cas.P
  try {
    cas.P = { ...draft, ...plan }
    const row = cas.send(g)
    if (row?.state === 'queued') cas.abort(g, row)
    if (row?.state !== 'flying' || row.fm?.state === 'aborted') return null
    if (row.strike) {
      // The native air simulation samples this during ingress. Only feed it
      // the last checked point, never a live unit reference through fog.
      row.strike.lase = { pos: () => row.target, unit: null }
    }
    return row
  } finally {
    cas.P = draft
  }
}

function guiding(row) {
  if (row.state !== 'flying') return false
  if (row.fm) return row.fm.state === 'laying'
  return ['transit', 'ingress', 'run'].includes(row.strike?.phase)
}

function drawLaser(ctx, g, lock) {
  if (!lock || !g.pr?.worldToScreen) return
  const project = p => g.pr.worldToScreen({ x: p.x, y: (g.groundY?.(p.x, p.z) || 0) + 1, z: p.z })
  const { x, y } = project(lock.u.pos)
  const end = project(lock.plan.target)
  if (![x, y, end.x, end.y].every(Number.isFinite)) return
  const progress = Math.min(1, Math.max(0, (g.time - lock.since) / LOCK))
  ctx.save()
  ctx.strokeStyle = '#ff493b'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(end.x, end.y)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(end.x, end.y, 9, -Math.PI / 2, (2 * progress - .5) * Math.PI)
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.restore()
}

export default async function setup(api) {
  const radio = await makeRadio(api)
  const key = api.id + ':ld1'
  // A small positive range avoids engine fallbacks that treat 0 as rifle range.
  // The sight calculation is independent of the ordinary weapon system.
  api.patchTable({ table: 'WDEF', add: { [key]: {
    cls: 'rifle', prop: api.id + ':optics', range: .01, eff: .01, dmg: 0, matDmg: 0,
    ap: 0, acc: 0, tracer: 0xff3529, modes: ['single'], mode: 'single',
    rof: 1, cdSingle: 1, gap: 1, burstN: 1, autoN: [1, 1], recoil: 0, recover: 1,
    supp: 0, suppR: 0, pen: 0, prec: 0, noMoveFire: true
  } } })
  api.patchTable({ table: 'WINFO', add: { [key]: {
    cls: 'Laser designator', model: 'LD-1', maker: 'Field Optics', cal: 'Laser',
    act: 'Optical', kg: 1.8, side: 'squad',
    d: ['150 m line of sight. Stand still on Free fire for a 3 s lock.',
      'Automatic strafing on groups and orbital fire on vehicles. Spends supply. Hold fire to stop.']
  } } })
  api.patchTable({ table: 'GUNS', add: { [key]: { cost: 25, roles: ['recon'] } } })

  let site, lock, last, next
  function release() {
    if (lock && lock.jobUntil != null && lock.u._jobT === lock.jobUntil) {
      lock.u._jobT = lock.previousJobT
    }
    lock = null
  }
  function reset() {
    release()
    site = null
    last = next = -Infinity
    radio.reset()
  }
  reset()

  function cancel(g, cas, why) {
    if (lock.row) cas.abort(g, lock.row)
    if (lock.called) {
      radio.cancelled(why)
      next = Math.max(next, g.time + 10)
    }
    release()
  }

  function update(g) {
    if (g.site !== site || g.time < last) { reset(); site = g.site }
    const cas = globalThis.__sys?.get?.('cas')
    if (!g.site || !g.fob || !g.campaign?.ship || g.visit || globalThis.__coop?.session?.active ||
        !cas || cas.disabled || cas.game !== g || !cas.P || !Array.isArray(cas.queue) ||
        !['geom', 'dangerClose', 'send', 'abort', 'pickTail', 'etaGuess'].every(k => typeof cas[k] === 'function') ||
        typeof g.nav?.los !== 'function') {
      if (lock || site) reset()
      return
    }
    if (g.paused) return
    // End guidance before the dead mark is mistaken for a broken laser.
    // Recall any remaining passes, leaving the pilot's actual round count intact.
    if (lock?.destroyed && lock.row?.strike) {
      if (guiding(lock.row)) cas.abort(g, lock.row)
      release()
    }
    // Passive reports for manual support require an observer in the field.
    // They do not authorize automatic requests or change the player's plan.
    const listening = g.squad.some(u => onMap(u) && u.alive && !u.downed &&
      u.side === 'friendly' && u.role === 'recon' && u.weaponKey === key)
    radio.update(g, cas.queue, listening)
    if (lock && canObserve(lock.u, key) && (!lock.row || guiding(lock.row))) holdJobs(lock, g.time)
    if (g.time - last < .2) return
    last = g.time
    if (!lock && (g.time < next || !g.active || !radio.ready() || !g.squad.some(u => canObserve(u, key)))) return
    // Hostile vehicle membership varies by spawn path in this build.
    const targets = [...new Set([...(g.hostileTargets || g.enemies || []), ...(g.vehicles || [])])]
    if (lock) {
      const { u, t, plan, anchor, row } = lock
      if (row && !guiding(row)) return release()
      const valid = g.squad.includes(u) && canObserve(u, key) && distance(anchor, u.pos) <= .5 &&
        targets.includes(t) && visible(g, u, t)
      // During an actual pass the aircraft is committed to its current line.
      const running = row?.strike?.phase === 'run'
      if (valid && !running) plan.target = point(t.pos)
      if (!valid) return cancel(g, cas, 'Laser lost.')
      if (!clear(g, cas, plan)) return cancel(g, cas, 'Danger close.')
      t.revealedUntil = Math.max(t.revealedUntil || 0, g.time + .4)
      if (row) {
        // Orbital aim reads the planner row up to muzzle exit.
        if (!running) row.target = point(plan.target)
        return
      }
    }
    if (!g.active || g.time < next || cas.P.open || cas.queue.some(q => q.state === 'queued' ||
        (q.state === 'flying' && (guiding(q) || q.fm?.state === 'firing' || q.kes && !q.kes.done)))) {
      if (lock) cancel(g, cas, 'Manual control.')
      return
    }
    if (!lock) {
      for (const u of g.squad) {
        if (!canObserve(u, key)) continue
        const contacts = targets.filter(t => visible(g, u, t))
        lock = choose(g, cas, u, contacts)
        if (lock) {
          holdJobs(lock, g.time)
          break
        }
      }
      return
    }
    if (g.time - lock.since < LOCK) return
    const { plan, u } = lock
    if (plan.weapon === 'gun') {
      const nearby = targets.filter(t => !t.isVehicle && t.pos && distance(t.pos, plan.target) <= GROUP_RADIUS && visible(g, u, t))
      if (nearby.length < 3) return release()
      const craft = gunAircraft(g, cas, plan)
      if (!craft) return release()
      plan.tail = craft.id
      // Use transit time for the air brief. The pilot's call sign comes from the selected tail.
      radio.start(lock, craft.name || craft.kind)
      lock.called = true
    } else {
      // A main-gun round leaves almost immediately. Hold the actual request
      // until the ship has read back the nine-line and Watchdog orders fire.
      if (!lock.called) {
        radio.start(lock, g.campaign.ship.name?.trim() || 'Bulwark')
        lock.called = true
        return
      }
      if (cas.etaGuess(g, plan) == null) {
        radio.cancelled('Main gun unavailable.', true)
        next = g.time + 10
        release()
        return
      }
      if (!radio.ready()) return
    }
    lock.row = dispatch(g, cas, plan)
    next = g.time + (lock.row ? INTERVAL : 10)
    if (lock.row) radio.sent(g)
    else {
      radio.cancelled('Request refused.', true)
      release()
    }
  }

  api.registerSystem({
    name: 'observer', update, siteLoaded: reset, aboard: reset, campaignLoaded: reset,
    hud(ctx, game) {
      if (game.site !== site) return
      drawLaser(ctx, game, lock)
      radio.hud(ctx, game)
    }
  })
}
