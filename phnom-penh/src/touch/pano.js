// A real 360° street photo (Mapillary, CC BY-SA 4.0) on the inside of a sphere: drag to look around,
// pinch or wheel to zoom. Renders only when something changed. lookAt(bearing) turns to a compass bearing.
// For the full-size street view (dive.js): a starting and widest field of view, an offset added to the
// look direction (the phone's own turning), and onOver(k) when a pinch asks for a wider view than the widest.
import * as THREE from 'three';
// follow: another pano to mirror (same compass bearing, tilt and zoom), for a 'then' photo under a divider.
export function createPano(box, { url, heading = 0, bearing = 0, onFail, onLoad, follow = null, cls = '', fov: fov0 = 72, fovMin = 30, fovMax = 95, onOver = null, onInput = null }) {
  const cv = document.createElement('canvas'); cv.className = 'pano-cv' + (cls ? ' ' + cls : ''); box.append(cv);
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'low-power' });
  r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(fov0, 1, 1, 1100);
  const geo = new THREE.SphereGeometry(500, 60, 40); geo.scale(-1, 1, 1);
  const mat = new THREE.MeshBasicMaterial({ color: 0x0b1220 }); scene.add(new THREE.Mesh(geo, mat));
  // image column u faces compass bearing heading + (u − 0.5)·360; three's lon θ shows column θ/360
  const lonFor = b => 180 + (b - heading);
  let lon = lonFor(bearing), lat = 0, fov = fov0, dirty = true, raf = 0, alive = true, spin = null, oLon = 0, oLat = 0, over = 0, wheelOver = 0, wheelT = 0, loaded = false;
  const setFov = f => { if (f !== fov) { fov = f; cam.fov = fov; cam.updateProjectionMatrix(); dirty = true; } };
  const tex = new THREE.TextureLoader().load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true; dirty = true; loaded = true; onLoad && onLoad(); }, undefined, () => onFail && onFail());
  // a resize empties the canvas; it is drawn again at once, so no frame is painted empty (1 Dec: while the panel's edge
  // was dragged the photo was empty on every frame and the simulated camera under it showed through)
  let made = false;
  const size = () => { const w = box.clientWidth, h = box.clientHeight; r.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); dirty = true; if (made && alive) draw(); };
  size();
  const ptr = new Map(); let g = null;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); spin = null; onInput && onInput();
    g = ptr.size === 1 ? { x: e.clientX, y: e.clientY, lon, lat } : (() => { const [a, b] = [...ptr.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), fov }; })(); });
  cv.addEventListener('pointermove', e => {
    if (!ptr.has(e.pointerId) || !g) return; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 1 && g.x != null) { const k = fov / box.clientHeight; lon = g.lon - (e.clientX - g.x) * k; lat = Math.max(-80, Math.min(80, g.lat + (e.clientY - g.y) * k)); }
    else if (ptr.size >= 2 && g.d) { const [a, b] = [...ptr.values()], raw = g.fov * g.d / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)); setFov(Math.max(fovMin, Math.min(fovMax, raw))); over = Math.max(0, raw / fovMax - 1); if (onOver) onOver(over, false); }
    dirty = true;
  });
  const up = e => { ptr.delete(e.pointerId); if (over && onOver && ptr.size < 2) { over = 0; onOver(0, true); } g = ptr.size === 1 ? (() => { const [q] = [...ptr.values()]; return { x: q.x, y: q.y, lon, lat }; })() : null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); onInput && onInput(); const raw = fov * Math.exp(e.deltaY * 0.001); setFov(Math.max(fovMin, Math.min(fovMax, raw)));
    // wheeling out at the widest view adds up, and lets go a moment after the wheel stops
    if (onOver) { wheelOver = raw > fovMax ? wheelOver + (raw / fovMax - 1) : 0; if (wheelOver > 0) { onOver(wheelOver, false); clearTimeout(wheelT); wheelT = setTimeout(() => { wheelOver = 0; if (alive) onOver(0, true); }, 260); } }
  }, { passive: false });
  const ro = new ResizeObserver(size); ro.observe(box);
  const v = new THREE.Vector3();
  const latNow = () => Math.max(-85, Math.min(85, lat + oLat));
  const draw = () => { const phi = THREE.MathUtils.degToRad(90 - latNow()), th = THREE.MathUtils.degToRad(lon + oLon); v.set(500 * Math.sin(phi) * Math.cos(th), 500 * Math.cos(phi), 500 * Math.sin(phi) * Math.sin(th)); cam.lookAt(v); r.render(scene, cam); dirty = false; };
  const loop = now => {
    if (!alive) return;
    if (follow) { const v = follow.view(), nl = lonFor(follow.bearing()); if (Math.abs(nl - lon) > 1e-3 || v.lat !== lat || v.fov !== fov) { lon = nl; lat = v.lat; setFov(v.fov); dirty = true; } }
    if (spin) { const u = Math.min(1, (now - spin.t0) / spin.ms), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; lon = spin.from + spin.by * e; dirty = true; if (u >= 1) spin = null; }
    if (dirty) draw();
    raf = requestAnimationFrame(loop);
  };
  made = true; raf = requestAnimationFrame(loop);
  return {
    lookAt(b) { lon = lonFor(b); dirty = true; },
    sweep(by = 360, ms = 6000) { spin = { t0: performance.now(), from: lon, by, ms }; },
    stop() { spin = null; },
    view() { return { lat: latNow(), fov }; },
    bearing() { return ((lon + oLon - 180 + heading) % 360 + 360) % 360; },
    get loaded() { return loaded; },
    // the phone's own turning, in degrees, added to where the finger has dragged the view
    setOffset(dLon, dLat) { if (dLon !== oLon || dLat !== oLat) { oLon = dLon; oLat = dLat; dirty = true; } },
    setView({ lat: la, fov: f } = {}) { if (la != null && la !== lat) { lat = la; dirty = true; } if (f != null) setFov(f); },
    setRange(lo, hi) { fovMin = lo; fovMax = hi; setFov(Math.max(lo, Math.min(hi, fov))); },
    // mean brightness (0–255) of the drawn picture, read straight after a draw; for checks
    probe() { draw(); const gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4); let s = 0;
      for (let a = 1; a < 8; a++) for (let b = 1; b < 8; b++) { gl.readPixels(Math.floor(w * a / 8), Math.floor(h * b / 8), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); s += px[0] + px[1] + px[2]; }
      return s / 147; },
    destroy() { alive = false; clearTimeout(wheelT); cancelAnimationFrame(raf); ro.disconnect(); tex.dispose(); geo.dispose(); mat.dispose(); r.dispose(); r.forceContextLoss?.(); cv.remove(); },
  };
}
