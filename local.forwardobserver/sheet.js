// A separate surface keeps the sheet above the tactical sidebars. The game's
// HUD canvas ignores pointer input, so only this panel captures a drag.
const key = 'local.forwardobserver:sheet'
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))

export function layoutSheet(w, h, height, pos, overlay) {
  const scale = Math.min(1, w / 380, h / 380)
  const left = 8 * scale, top = 52 * scale
  const right = w - 348 * scale, bottom = h - (height + 8) * scale
  const width = 340 * scale, size = height * scale
  let x = pos ? w * pos.x : right - (w >= 940 ? 264 : 10) * scale
  let y = pos ? h * pos.y : (h - size) * .37
  // The tactical intel panel can occupy the same space as the default sheet.
  // Dragged positions always win. An absent or hidden panel costs no space.
  if (!pos && overlay && x < overlay.right && x + width > overlay.left &&
      y < overlay.bottom && y + size > overlay.top) {
    const beside = overlay.left - width - 10
    if (beside >= 256) x = beside
    else if (overlay.bottom + 10 <= bottom) y = overlay.bottom + 10
    else if (overlay.top - size - 10 >= top) y = overlay.top - size - 10
    else if (beside >= left) x = beside
  }
  return {
    x: Math.round(clamp(x, left, right)),
    y: Math.round(clamp(y, top, bottom)),
    scale
  }
}

export function makeSheet() {
  let pos, panel, drag, height, lastDraw
  try {
    const p = JSON.parse(localStorage.getItem(key))
    if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) pos = p
  } catch {} // Storage is optional. Moving still works for this session.

  function save() {
    try {
      if (pos) localStorage.setItem(key, JSON.stringify(pos))
      else localStorage.removeItem(key)
    } catch {}
  }

  function place() {
    // Dropnauts applies the player's UI zoom to #ui independently of DPR.
    // Pointer events and screen bounds are in unzoomed client coordinates.
    const zoom = panel.currentCSSZoom || 1
    const intel = !pos && document.querySelector?.('#ui > #cv-overlay.is-on')
    const r = intel && intel.getBoundingClientRect()
    const bounds = r?.width && r.height ? {
      left: r.left / zoom, right: r.right / zoom, top: r.top / zoom, bottom: r.bottom / zoom
    } : null
    const { x, y, scale } = layoutSheet(innerWidth / zoom, innerHeight / zoom, height, pos, bounds)
    const transform = `translate(${x}px, ${y}px) scale(${scale})`
    if (panel.style.transform !== transform) panel.style.transform = transform
    return { x: x * zoom, y: y * zoom }
  }

  function attach(host, size) {
    panel = document.createElement('canvas')
    panel.id = 'local.forwardobserver-sheet'
    Object.assign(panel.style, {
      position: 'fixed', top: '0', left: '0', transformOrigin: 'top left',
      // Give the HUD a single, final box on insertion. Canvas backing store
      // changes and drag transforms must not resize the surrounding HUD.
      width: '340px', height: size + 'px', contain: 'strict',
      pointerEvents: 'auto', touchAction: 'none',
      zIndex: 'var(--z-hud-float, 20)', userSelect: 'none'
    })
    const header = e => {
      const r = panel.getBoundingClientRect()
      return e.clientY - r.top < 34 * r.width / 340
    }
    function finish(e) {
      if (!drag || e.pointerId !== drag.id) return
      drag = null
      panel.style.cursor = 'grab'
      save()
    }
    panel.addEventListener('pointerdown', e => {
      e.stopPropagation()
      if (drag || e.button !== 0 || !header(e)) return
      e.preventDefault()
      const r = panel.getBoundingClientRect()
      drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top }
      panel.setPointerCapture(e.pointerId)
      panel.style.cursor = 'grabbing'
    })
    panel.addEventListener('pointermove', e => {
      if (!drag) {
        panel.style.cursor = header(e) ? 'grab' : 'default'
        return
      }
      if (e.pointerId !== drag.id) return
      e.stopPropagation()
      pos = { x: (e.clientX - drag.dx) / innerWidth, y: (e.clientY - drag.dy) / innerHeight }
      const { x, y } = place()
      pos = { x: x / innerWidth, y: y / innerHeight }
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      panel.addEventListener(type, finish)
    }
    panel.addEventListener('dblclick', e => {
      if (!header(e)) return
      e.stopPropagation()
      pos = null
      place()
      save()
    })
    panel.title = 'Drag the header to move • Double-click the header to reset'
    host.appendChild(panel)
    // The game stops drawing the tactical HUD in other views and photo mode.
    const current = panel
    requestAnimationFrame(function check() {
      if (panel !== current) return
      if (performance.now() - lastDraw > 250) hide()
      else requestAnimationFrame(check)
    })
  }

  function hide() {
    if (drag) save()
    drag = null
    panel?.remove()
    panel = null
  }

  function begin(ctx, size) {
    const host = document.getElementById('ui')
    if (!host) {
      // Fall back to the game's HUD if the desktop UI host changes.
      const { x, y, scale } = layoutSheet(ctx.canvas.width, ctx.canvas.height, size, pos)
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      return ctx
    }
    lastDraw = performance.now()
    if (!panel) attach(host, size)
    const ratio = (window.devicePixelRatio || 1) * (panel.currentCSSZoom || 1)
    if (height !== size || panel.width !== Math.round(340 * ratio) ||
        panel.height !== Math.round(size * ratio)) {
      height = size
      panel.width = Math.round(340 * ratio)
      panel.height = Math.round(size * ratio)
      panel.style.height = size + 'px'
    }
    place()
    const surface = panel.getContext('2d')
    surface.save()
    surface.scale(ratio, ratio)
    surface.clearRect(0, 0, 340, size)
    return surface
  }
  return { begin, hide }
}
