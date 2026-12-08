// The 3D city: ground (map + water + rain wetness + river-model overlay), 81k mapped building
// footprints with heights, sky with the real sun for 27 Nov, clouds and rain curtains from the
// illustrative storm, sensor glyphs, knowledge pulses, the forecast outline. three.js, WebGL2.
import * as THREE from 'three';
import { paintGround, paintLights, addWindowLights, extentOf, iconCanvas, cloudCanvas, streakCanvas } from './textures.js';
import { sunPosition, scenarioDate } from './sun.js';
import { rainAt, sampleGrid } from '../kernels/storm.js';
import { PAL } from '../palette.js';

const W2 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);     // local metres (x east, y north) → three
export const RAIN_DOM = { x0: -26000, x1: 16000, y0: -20000, y1: 20000, nx: 128, ny: 128 };

const NOISE = /* glsl */`
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
`;
const SKYFN = /* glsl */`
uniform vec3 uSkyTop, uSkyHor, uSunDir, uSunCol, uGlowDir, uGlowCol;
vec3 skyColor(vec3 d){ float h = clamp(d.y, -0.2, 1.0); vec3 c = mix(uSkyHor, uSkyTop, pow(max(h,0.0), 0.55));
  float s = max(dot(normalize(d), uSunDir), 0.0); c += uSunCol * (pow(s, 8.0)*0.25 + pow(s, 600.0)*3.0);
  // first and last light: a band of colour low in the sky, strongest toward the sun
  if (uGlowCol.r > 0.002) {
    float gz = max(dot(normalize(vec3(d.x, 0.0, d.z) + vec3(1e-4, 0.0, 0.0)), uGlowDir), 0.0);
    float gh = 1.0 - smoothstep(0.0, 0.36, h); c += uGlowCol * (0.1 + 0.9*gz*gz*gz) * gh * gh;
  }
  return c; }
`;

function decodeBuildings(buf) {
  const dv = new DataView(buf), out = [];
  let o = 0;
  while (o < buf.byteLength) {
    const n = dv.getUint8(o), h = dv.getUint8(o + 1), f = dv.getUint8(o + 2); o += 3;
    const xs = new Float32Array(n), ys = new Float32Array(n);
    for (let k = 0; k < n; k++) { xs[k] = dv.getInt16(o, true) / 2; ys[k] = dv.getInt16(o + 2, true) / 2; o += 4; }
    out.push({ n, h, f, xs, ys });
  }
  return out;
}

const PALETTE = [[234, 224, 200], [228, 200, 138], [238, 234, 224], [233, 204, 176], [176, 200, 190], [222, 214, 196], [214, 196, 168]];

// buildings grouped into square blocks of the map, each with its centre
function buildingBlocks(list, tile = 2200) {
  const chunks = new Map();
  for (let b = 0; b < list.length; b++) {
    const B = list[b]; let cx = 0, cy = 0;
    for (let k = 0; k < B.n; k++) { cx += B.xs[k]; cy += B.ys[k]; }
    cx /= B.n; cy /= B.n;
    const key = Math.floor(cx / tile) + ':' + Math.floor(cy / tile);
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push(B);
  }
  return [...chunks].map(([key, arr]) => { const [i, j] = key.split(':').map(Number); return { arr, cx: (i + 0.5) * tile, cy: (j + 0.5) * tile }; });
}
// one block as one mesh's geometry
function blockGeometry(arr) {
  {
    let nv = 0, ni = 0;
    for (const B of arr) { nv += B.n * 2; ni += B.n * 6 + (B.n - 2) * 3; }
    // two runs of triangles: first every roof and the walls of tall buildings, then the walls of low ones,
    // so a block far from the camera can be drawn from the first run alone (userData.farCount)
    const pos = new Float32Array(nv * 3), col = new Uint8Array(nv * 4), far = new Uint32Array(ni), low = new Uint32Array(ni);
    let v = 0, ii = 0, jj = 0;
    for (const B of arr) {
      const h = B.h;
      const seed = (Math.abs(Math.round(B.xs[0] * 7 + B.ys[0] * 13)) % 997);
      let c = PALETTE[seed % PALETTE.length];
      if (h >= 40) c = [150 + seed % 20, 170 + seed % 18, 190 + seed % 14];
      else if (h >= 18) c = [222 - seed % 18, 216 - seed % 16, 204 - seed % 20];
      const base = v;
      for (let k = 0; k < B.n; k++) {
        pos.set([B.xs[k], 0, -B.ys[k]], v * 3); col.set([c[0], c[1], c[2], 0], v * 4); v++;
        pos.set([B.xs[k], h, -B.ys[k]], v * 3); col.set([c[0], c[1], c[2], 255], v * 4); v++;
      }
      for (let k = 0; k < B.n; k++) {
        const k2 = (k + 1) % B.n, b0 = base + k * 2, b1 = base + k2 * 2;
        if (h >= 18) { far[ii++] = b0; far[ii++] = b1; far[ii++] = b1 + 1; far[ii++] = b0; far[ii++] = b1 + 1; far[ii++] = b0 + 1; }
        else { low[jj++] = b0; low[jj++] = b1; low[jj++] = b1 + 1; low[jj++] = b0; low[jj++] = b1 + 1; low[jj++] = b0 + 1; }
      }
      // roof: fan if convex, otherwise ear clipping
      let convex = true, sgn = 0;
      for (let k = 0; k < B.n && convex; k++) {
        const a = k, b = (k + 1) % B.n, d = (k + 2) % B.n;
        const cr = (B.xs[b] - B.xs[a]) * (B.ys[d] - B.ys[b]) - (B.ys[b] - B.ys[a]) * (B.xs[d] - B.xs[b]);
        if (Math.abs(cr) < 1e-6) continue;
        if (!sgn) sgn = Math.sign(cr); else if (Math.sign(cr) !== sgn) convex = false;
      }
      if (convex) {
        for (let k = 1; k < B.n - 1; k++) { far[ii++] = base + 1; far[ii++] = base + k * 2 + 1; far[ii++] = base + (k + 1) * 2 + 1; }
      } else {
        const contour = []; for (let k = 0; k < B.n; k++) contour.push(new THREE.Vector2(B.xs[k], B.ys[k]));
        const faces = THREE.ShapeUtils.triangulateShape(contour, []);
        for (const f of faces) {
          const cr = (B.xs[f[1]] - B.xs[f[0]]) * (B.ys[f[2]] - B.ys[f[0]]) - (B.ys[f[1]] - B.ys[f[0]]) * (B.xs[f[2]] - B.xs[f[0]]);
          const [a, b, d] = cr >= 0 ? f : [f[0], f[2], f[1]];
          far[ii++] = base + a * 2 + 1; far[ii++] = base + b * 2 + 1; far[ii++] = base + d * 2 + 1;
        }
        for (let k = faces.length; k < B.n - 2; k++) { far[ii++] = base + 1; far[ii++] = base + 1; far[ii++] = base + 1; }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    const idx = new Uint32Array(ii + jj); idx.set(far.subarray(0, ii)); idx.set(low.subarray(0, jj), ii);
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.userData.farCount = ii;
    g.computeBoundingSphere();
    return g;
  }
}

export function createWorld(canvas, data, opts = {}) {
  const tier = opts.tier || 'mid';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve, stencil: !!opts.shadows });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier === 'high' ? 2 : tier === 'mid' ? 1.6 : 1));
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 20, 120000);
  scene.fog = new THREE.Fog(0xcfd6dc, 8000, 40000);

  const { geo, terrain } = data;
  const U = {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
    uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
    uTime: { value: 0 }, uDusk: { value: 0 }, uRise: { value: 1 }, uRiseO: { value: new THREE.Vector2(1128, 1484) },
    uRain: { value: null }, uRainDom: { value: new THREE.Vector4(RAIN_DOM.x0, RAIN_DOM.y0, RAIN_DOM.x1 - RAIN_DOM.x0, RAIN_DOM.y1 - RAIN_DOM.y0) },
    uFlood: { value: null }, uFloodOn: { value: 0 }, uFloodB: { value: 0 }, uFloodDom: { value: new THREE.Vector4() },
    uSel: { value: new THREE.Vector3(0, 0, -1) }, uCamDist: { value: 10000 }, uGhost: { value: 0 },
    // the look of night, first light and the storm: how dark it is (0 day, 1 night), how near sunrise or sunset,
    // the colour low in the sky toward the sun, lightning, and the city's lamp light as a picture
    uNight: { value: 0 }, uTwi: { value: 0 }, uGold: { value: 0 }, uGlowDir: { value: new THREE.Vector3(1, 0, 0) }, uGlowCol: { value: new THREE.Color(0, 0, 0) },
    uFlash: { value: 0 }, uFlashPos: { value: new THREE.Vector2() }, uCloudDark: { value: new THREE.Color() }, uCloudLit: { value: new THREE.Color() }, uLights: { value: null }, uLightsDom: { value: new THREE.Vector4(0, 0, 1, 1) }, uBuiltNear: { value: +opts.lod > 1 ? +opts.lod : opts.lod ? 6000 : 0 },
  };

  // rain field: R rain now, G wetness, B cloud shade, A forecast (+30 min) — all 0..255
  const rainData = new Uint8Array(RAIN_DOM.nx * RAIN_DOM.ny * 4);
  const rainTex = new THREE.DataTexture(rainData, RAIN_DOM.nx, RAIN_DOM.ny, THREE.RGBAFormat);
  rainTex.magFilter = rainTex.minFilter = THREE.LinearFilter; rainTex.flipY = false; rainTex.needsUpdate = true;
  U.uRain.value = rainTex;

  // ---------- sky ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `${NOISE}${SKYFN} varying vec3 vDir; uniform float uNight, uFlash;
      void main(){ vec3 d = normalize(vDir); vec3 c = skyColor(d);
      // stars: one in some cells of the sky, out by day and near the horizon
      if (uNight > 0.01 && d.y > 0.03) {
        vec2 sp = vec2(atan(d.z, d.x) * 44.0, d.y * 70.0), ip = floor(sp); float sr = hash(ip);
        vec2 so = vec2(hash(ip + 3.1), hash(ip + 7.7)) * 0.6 + 0.2;
        c += vec3(0.85, 0.9, 1.0) * step(0.78, sr) * smoothstep(0.12, 0.0, length(fract(sp) - so)) * (0.35 + sr) * uNight * smoothstep(0.03, 0.3, d.y);
      }
      c += vec3(0.5, 0.6, 0.9) * uFlash * 0.16 * (1.0 - smoothstep(0.0, 0.7, d.y));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  sky.renderOrder = -10; scene.add(sky);

  // ---------- ground ----------
  const groundMat = (tex, ext, inner) => new THREE.ShaderMaterial({
    uniforms: { ...U, uMap: { value: tex }, uExt: { value: new THREE.Vector4(ext.x0, ext.y0, ext.x1 - ext.x0, ext.y1 - ext.y0) }, uInner: { value: inner ? 1 : 0 }, ...THREE.UniformsLib.fog },
    fog: true,
    polygonOffset: true, polygonOffsetFactor: inner ? -1 : 0, polygonOffsetUnits: inner ? -2 : 0,
    vertexShader: `varying vec3 vWorld; varying vec2 vUv;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 wp = modelMatrix*vec4(position,1.0); vWorld = wp.xyz; vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `${NOISE}${SKYFN}
      uniform sampler2D uMap, uRain, uFlood, uLights; uniform vec4 uRainDom, uFloodDom, uExt, uLightsDom; uniform float uTime, uFloodOn, uInner, uDusk, uGhost, uNight, uTwi, uGold, uFlash, uBuiltNear; uniform vec3 uAmb, uSel; uniform vec2 uFlashPos;
      varying vec3 vWorld; varying vec2 vUv;
      #include <fog_pars_fragment>
      void main(){
        vec4 m = texture2D(uMap, vUv);
        vec2 xy = vec2(vWorld.x, -vWorld.z);
        vec2 ru = (xy - uRainDom.xy) / uRainDom.zw; vec4 rf = texture2D(uRain, vec2(ru.x, 1.0 - ru.y));
        float wet = clamp(rf.g*1.4, 0.0, 1.0);
        // cloud shadow: the storm's shade, broken up so its edge reads as cloud
        float shade = rf.b; if (shade > 0.004) shade = clamp(shade * (0.72 + 0.56*noise(xy*0.0011 + vec2(uTime*0.03, 0.0))), 0.0, 1.0);
        float water = 1.0 - m.a;
        vec2 dxy = dFdx(xy), dyy = dFdy(xy); float px = abs(dxy.x) + abs(dxy.y) + abs(dyy.x) + abs(dyy.y);
        // lightning: a cold light around where it struck
        float fl = 0.0; if (uFlash > 0.0) { vec2 fd = xy - uFlashPos; fl = uFlash * exp(-dot(fd, fd) / 2.4e7); }
        vec3 light = (uAmb + uSunCol * (max(uSunDir.y, 0.0) * 0.95 + 0.10*uTwi) * (1.0 - shade*0.8)) * (1.0 - shade*0.4);
        light += vec3(0.62, 0.72, 1.0) * fl * 0.42;
        vec3 V = normalize(cameraPosition - vWorld);
        // lamps and windows after dark, and under the storm where it gets dark enough for them (the city's light as a picture, uLights)
        float lampOn = max(uDusk, smoothstep(0.45, 0.9, rf.b) * 0.55), inL = 0.0;
        vec2 lu = (xy - uLightsDom.xy) / uLightsDom.zw, luv = vec2(lu.x, 1.0 - lu.y);
        vec2 ldx = vec2(dxy.x, -dxy.y) / uLightsDom.zw, ldy = vec2(dyy.x, -dyy.y) / uLightsDom.zw;
        if (lampOn > 0.01) inL = smoothstep(0.0, 0.04, lu.x) * smoothstep(1.0, 0.96, lu.x) * smoothstep(0.0, 0.04, lu.y) * smoothstep(1.0, 0.96, lu.y);
        // ---- land (each part runs only where it has something to draw)
        vec3 land = vec3(0.0);
        if (water < 0.99) {
          land = m.rgb * light;
          // far from the camera low walls are not drawn (see lod below); there the ground itself takes the tone of built-up
          // land from the footprints in the lights picture's blue channel, so a district of small houses still reads as one
          if (uBuiltNear > 0.0) {
            float fk = smoothstep(uBuiltNear + 1000.0, uBuiltNear + 3500.0, length(cameraPosition - vWorld));
            if (fk > 0.0) {
              vec4 Lb = textureGrad(uLights, luv, ldx, ldy);
              float inB = smoothstep(0.0, 0.02, lu.x) * smoothstep(1.0, 0.98, lu.x) * smoothstep(0.0, 0.02, lu.y) * smoothstep(1.0, 0.98, lu.y);
              land *= 1.0 - 0.52 * clamp((Lb.b - Lb.r) * 1.5, 0.0, 1.0) * fk * inB;
            }
          }
          // after dark, and under the storm, the map's colours pull together toward blue
          float cool = max(uNight*0.6, shade*0.55);
          if (cool > 0.0) { float lum = dot(land, vec3(0.3, 0.55, 0.15)); land = mix(land, lum * vec3(0.72, 0.9, 1.3), cool); }
          // wet streets: darker, sky in them
          if (wet > 0.004) {
            vec3 wn = normalize(vec3(noise(xy*0.15 + uTime*0.4) - 0.5, 9.0, noise(xy*0.15 + 13.0 - uTime*0.4) - 0.5));
            land = mix(land, land*0.56 + skyColor(reflect(-V, wn))*0.24, wet);
          }
          // rain landing, close up
          if (rf.r > 0.04 && px < 5.0) land += vec3(0.5, 0.56, 0.64) * step(0.9, noise(xy*0.6 + vec2(0.0, uTime*11.0))) * smoothstep(5.0, 1.2, px) * smoothstep(0.04, 0.3, rf.r) * (0.25 + dot(light, vec3(0.33)));
          if (inL > 0.0) {
            float L = textureGrad(uLights, luv, ldx, ldy).r * inL;
            land += mix(vec3(1.0, 0.48, 0.16), vec3(1.0, 0.72, 0.40), smoothstep(0.25, 0.9, L)) * L * lampOn * (0.95 + wet*1.0);
          }
          // the hour after sunrise and before sunset: what the sun reaches goes gold, the rest blue
          if (uGold > 0.0) { float gl = dot(land, vec3(0.3, 0.55, 0.15)); land *= mix(vec3(1.0), mix(vec3(0.80, 0.92, 1.28), vec3(1.2, 1.02, 0.74), smoothstep(0.05, 0.32, gl)), uGold); }
        }
        // ---- the rivers: silt brown with sky in them, ripples, and the sun's glint
        vec2 q = xy*0.012 + vec2(uTime*0.05, uTime*0.02);
        vec3 R2 = vec3(0.0, 1.0, 0.0), wc = vec3(0.0);
        if (water > 0.01 || (uInner > 0.5 && uFloodOn > 0.0)) {
          vec3 n2 = normalize(vec3((noise(q)-0.5)*0.6 + (noise(q*3.1)-0.5)*0.3, 6.0, (noise(q+5.2)-0.5)*0.6 + (noise(q*2.7+1.3)-0.5)*0.3));
          R2 = reflect(-V, n2);
          if (water > 0.01) {
            float fres = 0.04 + 0.96*pow(1.0 - max(V.y, 0.0), 5.0);
            vec3 silt = vec3(0.17, 0.25, 0.22) * (uAmb*1.5 + uSunCol*0.3);
            // near sunrise and sunset the rivers take the low sky, ripples turning some of it toward the sun; at night a little of the sky and the city's glow
            vec3 Rs = R2; if (uTwi > 0.0) Rs = normalize(vec3(R2.x, R2.y * mix(1.0, 0.4, uTwi), R2.z) + uGlowDir * 0.55 * uGold);
            wc = mix(silt, skyColor(Rs), clamp(fres*0.85 + 0.12 + uTwi*0.42 + uNight*0.3, 0.0, 1.0));
            wc += uSunCol * pow(max(dot(R2, uSunDir), 0.0), 240.0) * 2.5 * (1.0 - shade);
            if (uTwi > 0.0) wc += uSunCol * pow(max(dot(Rs, uSunDir), 0.0), 10.0) * 0.9 * uTwi;
            if (inL > 0.0) wc += vec3(1.0, 0.62, 0.3) * textureGrad(uLights, luv + n2.xz * 0.012, ldx * 16.0, ldy * 16.0).r * inL * lampOn * 1.6;   // blurred: the glow
            wc += vec3(0.62, 0.72, 1.0) * fl * 0.3;
            wc *= 1.0 - shade*0.3;
          }
        }
        vec3 col = mix(land, wc, water);
        // Sky Reach: modelled river water over land
        if (uInner > 0.5 && uFloodOn > 0.0) {
          vec2 fu = (xy - uFloodDom.xy) / uFloodDom.zw; float f = texture2D(uFlood, vec2(fu.x, 1.0 - fu.y)).r;
          vec3 fc = mix(vec3(0.10, 0.45, 0.55), skyColor(R2)*0.6, 0.35) + vec3(0.02,0.08,0.10)*noise(q*4.0);
          col = mix(col, fc, f * uFloodOn * 0.82 * (1.0 - water));
        }
        // forecast for +30 min: a silver dashed outline where heavy rain is expected, a faint fill inside
        float fc = rf.a * 100.0;
        float edgeD = abs(fc - 25.0) / max(fwidth(fc), 0.05);
        float dash = step(0.45, fract((xy.x + xy.y) / 380.0));
        col = mix(col, vec3(0.86, 0.9, 0.95), smoothstep(25.0, 40.0, fc) * 0.10 * uGhost);
        col = mix(col, vec3(0.92, 0.95, 1.0), (1.0 - smoothstep(0.6, 1.8, edgeD)) * dash * 0.95 * uGhost);
        // selection ring on the ground
        if (uSel.z > 0.0) { float d = length(xy - uSel.xy); float ring = smoothstep(uSel.z*0.9, uSel.z, d) * (1.0 - smoothstep(uSel.z, uSel.z*1.12, d)); col = mix(col, vec3(0.96, 0.77, 0.32), ring*0.9); }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });

  const outerExt = extentOf(geo, 'outer'), innerExt = extentOf(geo, 'inner', terrain);
  const big = tier === 'low' ? 2048 : 4096;
  const outerCv = paintGround(tier === 'low' ? 1024 : 2048, tier === 'low' ? 1024 : 2048, outerExt, geo, terrain, false, opts.look);
  const innerW = big, innerH = Math.round(big * (innerExt.y1 - innerExt.y0) / (innerExt.x1 - innerExt.x0));
  const innerCv = paintGround(innerW, innerH, innerExt, geo, terrain, true, opts.look);
  const mkTex = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  const plane = (ext, tex, inner) => {
    const g = new THREE.PlaneGeometry(ext.x1 - ext.x0, ext.y1 - ext.y0);
    g.rotateX(-Math.PI / 2); g.translate((ext.x0 + ext.x1) / 2, 0, -(ext.y0 + ext.y1) / 2);
    const m = new THREE.Mesh(g, groundMat(tex, ext, inner)); m.renderOrder = inner ? -1 : -2; return m;
  };
  const outer = plane(outerExt, mkTex(outerCv), false), inner = plane(innerExt, mkTex(innerCv), true);
  scene.add(outer, inner);
  // a horizon disc so the far edge of the map is not a cliff
  const horizon = new THREE.Mesh(new THREE.RingGeometry(26000, 90000, 64, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb9b08e, fog: true }));
  horizon.position.set(-5000, -2, 0); scene.add(horizon);

  // Sky Reach overlay texture (DEM grid)
  const tg = terrain.grid;
  const floodData = new Uint8Array(tg.w * tg.h);
  const floodTex = new THREE.DataTexture(floodData, tg.w, tg.h, THREE.RedFormat);
  floodTex.magFilter = floodTex.minFilter = THREE.LinearFilter; floodTex.flipY = false;
  U.uFlood.value = floodTex;
  U.uFloodDom.value.set(innerExt.x0, innerExt.y0, innerExt.x1 - innerExt.x0, innerExt.y1 - innerExt.y0);

  // ---------- buildings ----------
  const bmat = new THREE.ShaderMaterial({
    uniforms: { ...U, ...THREE.UniformsLib.fog }, fog: true, vertexColors: true,
    vertexShader: `uniform float uRise; uniform vec2 uRiseO; varying vec3 vWorld; varying vec4 vCol;
      #include <fog_pars_vertex>
      void main(){ vec3 p = position; float d = length(vec2(p.x, -p.z) - uRiseO);
        float r = clamp(uRise*1.5 - d/14000.0, 0.0, 1.0); r = 1.0 - pow(1.0 - r, 3.0); p.y *= max(r, 0.002);
        vec4 wp = modelMatrix*vec4(p,1.0); vWorld = wp.xyz; vCol = color; vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `${NOISE}${SKYFN}
      uniform sampler2D uRain; uniform vec4 uRainDom; uniform vec3 uAmb; uniform float uDusk, uNight, uTwi, uGold, uFlash; uniform vec3 uSel; uniform vec2 uFlashPos;
      uniform sampler2D uFlood; uniform vec4 uFloodDom; uniform float uFloodB;
      varying vec3 vWorld; varying vec4 vCol;
      #include <fog_pars_fragment>
      void main(){
        vec3 dWx = dFdx(vWorld), dWy = dFdy(vWorld);
        vec3 n = normalize(cross(dWx, dWy));
        float px = abs(dWx.x) + abs(dWx.z) + abs(dWy.x) + abs(dWy.z);     // metres of ground across one pixel
        vec3 base = pow(vCol.rgb, vec3(2.2));
        float roof = step(0.7, abs(n.y));
        vec2 xy = vec2(vWorld.x, -vWorld.z);
        vec2 ru = (xy - uRainDom.xy)/uRainDom.zw; vec4 rf = texture2D(uRain, vec2(ru.x, 1.0 - ru.y));
        float wet = clamp(rf.g*1.4, 0.0, 1.0), shade = rf.b;
        float ndl = max(dot(n, uSunDir), 0.0);
        // lightning lights roofs and the walls that face it
        vec3 flashL = vec3(0.0); if (uFlash > 0.0) { vec2 fd = xy - uFlashPos; flashL = vec3(0.62, 0.72, 1.0) * uFlash * exp(-dot(fd, fd) / 2.4e7) * (0.22 + 0.24*max(n.y, 0.0)); }
        vec3 skyL = uAmb * (1.0 - shade*0.3), sunL = uSunCol * 1.05 * (1.0 - shade*0.8);
        vec3 col = base * (skyL * (0.75 + 0.25*n.y) + sunL * ndl + flashL);
        float ao = mix(0.5, 1.0, pow(vCol.a, 0.6));
        // lights come on at dusk and go out one by one at first light (under a daytime storm only the street lamps come on: see the ground)
        float lampOn = uDusk, lampK = min(1.0, lampOn*2.5);
        float cool = max(uNight*0.6, shade*0.45);          // after dark and under the storm the colours pull toward blue
        if (roof > 0.5) {
          float hh = fract(dot(vCol.rgb, vec3(12.9898, 78.233, 37.719)) * 43.7585);
          vec3 tile = vec3(0.55, 0.20, 0.12), conc = base * 0.78 + vec3(0.04);
          vec3 rc = hh < 0.3 ? tile : conc;
          // roofs catch the first and last light while the streets are still in shade
          col = rc * (skyL + sunL * (max(uSunDir.y, 0.0) + 0.6*uTwi) + flashL);
          #ifdef FAR_ROOFS
          col *= vec3(FAR_ROOFS, FAR_ROOFS, FAR_ROOFS * 1.06);   // a far block is drawn without its low walls: its roofs carry the walls' and the shade's darker tone
          #endif
          if (cool > 0.0) { float rl = dot(col, vec3(0.3, 0.55, 0.15)); col = mix(col, rl * vec3(0.72, 0.9, 1.3), cool); }
          // a lamp or a lit skylight on some roofs
          if (lampK > 0.0) {
            vec2 rcell = xy / 6.5; float rh = hash(floor(rcell) + 3.7);
            float spot = step(1.0 - 0.075*lampOn, rh) * smoothstep(0.5, 0.12, length(fract(rcell) - 0.5));
            col += mix(vec3(1.0, 0.66, 0.30), vec3(0.80, 0.90, 1.0), step(0.985, rh)) * lampK * mix(spot*1.5, 0.05, smoothstep(3.0, 10.0, px));
          }
        } else {
          if (cool > 0.0) { float wl = dot(col, vec3(0.3, 0.55, 0.15)); col = mix(col, wl * vec3(0.72, 0.9, 1.3), cool); }
          // windows: glass by day, some lit after dark; far off they run together into a faint glow on some floors
          float far = smoothstep(2.2, 7.0, px);
          if (far < 1.0) {
            vec3 t = normalize(vec3(-n.z, 0.0, n.x));
            float u = dot(vWorld, t);
            vec2 cell = vec2(fract(u/3.4), fract(vWorld.y/3.3));
            float win = step(0.2, cell.x)*step(cell.x, 0.8)*step(0.3, cell.y)*step(cell.y, 0.8)*step(2.5, vWorld.y)*step(vWorld.y, max(vCol.a*400.0, 3.0));
            if (win > 0.0) {
              vec3 glass = mix(vec3(0.05,0.07,0.09), skyColor(reflect(normalize(vWorld - cameraPosition), n))*0.55, 0.6);
              if (lampK > 0.0) {
                float h = hash(vec2(floor(u/3.4), floor(vWorld.y/3.3)) + floor(xy/40.0));
                glass += mix(vec3(1.0, 0.62, 0.27), vec3(0.72, 0.86, 1.0), step(0.9, fract(h*7.13))) * step(1.0 - 0.3*lampOn, h) * lampK * 1.6;
              }
              col = mix(col, glass, win*0.8 * (1.0 - far));
            }
          }
          if (lampK * far > 0.0) col += vec3(1.0, 0.62, 0.27) * lampK * far * step(2.5, vWorld.y) * (0.02 + 0.16*step(0.72, hash(floor(xy/45.0) + floor(vWorld.y/6.6))));
          col *= ao;
        }
        if (uGold > 0.0) { float gl = dot(col, vec3(0.3, 0.55, 0.15)); col *= mix(vec3(1.0), mix(vec3(0.80, 0.92, 1.28), vec3(1.2, 1.02, 0.74), smoothstep(0.05, 0.32, gl)), uGold); }
        if (wet > 0.004) col = mix(col, col*0.7 + skyColor(reflect(normalize(vWorld - cameraPosition), n))*0.08, wet*0.8);
        if (uSel.z > 0.0) { float d = length(xy - uSel.xy); col += vec3(0.5, 0.38, 0.1) * (1.0 - smoothstep(uSel.z*0.2, uSel.z, d)) * 0.35; }
        // a card that marks ground (where satellites used to see water) marks the buildings standing on it too
        if (uFloodB > 0.0) { vec2 fu = (xy - uFloodDom.xy) / uFloodDom.zw; if (fu.x > 0.0 && fu.x < 1.0 && fu.y > 0.0 && fu.y < 1.0) col = mix(col, vec3(0.13, 0.47, 0.86), texture2D(uFlood, vec2(fu.x, 1.0 - fu.y)).r * uFloodB * 0.72); }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  // the same material for blocks drawn from their far run (roofs and tall walls only)
  const bmatFar = bmat.clone(); bmatFar.uniforms = bmat.uniforms; bmatFar.defines = { FAR_ROOFS: (opts.farRoofs ?? 0.5).toFixed(2) };
  const tm = { t0: performance.now() };
  const bList = decodeBuildings(data.buildings); tm.decode = performance.now() - tm.t0;
  // with { lazyBuildings: metres }: blocks whose centre is within that distance of the map's origin are made now,
  // the rest one at a time once the page is drawing, nearest first
  const blocks = buildingBlocks(bList), lazyR = +opts.lazyBuildings || Infinity;
  const blocksLater = blocks.filter(b => Math.hypot(b.cx, b.cy) >= lazyR).sort((a, b) => Math.hypot(a.cx, a.cy) - Math.hypot(b.cx, b.cy));
  const bGeoms = [], bMeshes = [], sMeshes = [];
  let addShadow = null;
  let lightsCv = null, lightsTex = null;
  const addBlock = b => { const g = blockGeometry(b.arr); bGeoms.push(g); const m = new THREE.Mesh(g, bmat); scene.add(m); bMeshes.push(m); if (addShadow) addShadow(g); if (lightsCv) { addWindowLights(lightsCv, innerExt, b.arr); lightsDirty = true; } };
  // the night-lights picture goes to the graphics chip at most twice a second while blocks arrive, not once per block (8 Dec: on a slow phone each upload was a dropped frame)
  let lightsDirty = false, lightsUp = 0;
  for (const b of blocks) if (Math.hypot(b.cx, b.cy) < lazyR) addBlock(b);
  tm.blocks = performance.now() - tm.t0;

  // ---------- building shadows (opt-in: createWorld(..., { shadows: true })) ----------
  // The building meshes are drawn a second time with every vertex slid along the sun ray onto the ground plane
  // (the ground is flat at y = 0 under the whole map), so walls and roofs sweep out each building's shadow.
  // A stencil test lets each ground pixel take the shadow once, so overlapping shadows do not darken twice.
  // The result multiplies the picture by the ratio of ambient light to ambient + sun, which is how the ground
  // shader lights itself, so shade follows sun colour, golden hour and the storm's cloud shade.
  const SHADOW = { uShadowK: { value: 0 }, uShadowCap: { value: 700 } };
  let shadowsOn = !!opts.shadows, shadowK = 0;
  const shadowGroup = new THREE.Group(); shadowGroup.visible = false; scene.add(shadowGroup);
  if (opts.shadows) {
    const smat = new THREE.ShaderMaterial({
      uniforms: { ...U, ...SHADOW, ...THREE.UniformsLib.fog }, fog: true,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp,
      vertexShader: `uniform float uRise, uShadowCap; uniform vec2 uRiseO; uniform vec3 uSunDir; varying vec2 vGround;
        #include <fog_pars_vertex>
        void main(){ vec3 p = position; float d = length(vec2(p.x, -p.z) - uRiseO);
          float r = clamp(uRise*1.5 - d/14000.0, 0.0, 1.0); r = 1.0 - pow(1.0 - r, 3.0); p.y *= max(r, 0.002);
          vec2 off = -uSunDir.xz / max(uSunDir.y, 0.02) * p.y; float L = length(off); if (L > uShadowCap) off *= uShadowCap / L;
          p = vec3(p.x + off.x, 0.0, p.z + off.y);
          vGround = vec2(p.x, -p.z);
          vec4 mvPosition = viewMatrix*modelMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D uRain; uniform vec4 uRainDom; uniform vec3 uAmb, uSunCol, uSunDir; uniform float uTwi, uShadowK; varying vec2 vGround;
        #include <fog_pars_fragment>
        void main(){
          vec2 ru = (vGround - uRainDom.xy) / uRainDom.zw; float cloud = texture2D(uRain, vec2(ru.x, 1.0 - ru.y)).b;
          vec3 sun = uSunCol * (max(uSunDir.y, 0.0) * 0.95 + 0.10 * uTwi) * (1.0 - cloud * 0.8);
          vec3 ratio = pow(clamp(uAmb / max(uAmb + sun, vec3(1e-4)), 0.3, 1.0), vec3(0.4545));
          vec3 f = mix(vec3(1.0), ratio, uShadowK);
          f = mix(f, vec3(1.0), smoothstep(fogNear, fogFar, vFogDepth));
          gl_FragColor = vec4(f, 1.0);
        }`,
    });
    // each shadow mesh shares the building mesh's buffers; its bounds grow by the longest shadow
    addShadow = g => {
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', g.attributes.position); sg.setIndex(g.index);
      sg.boundingSphere = g.boundingSphere.clone(); sg.boundingSphere.radius += SHADOW.uShadowCap.value;
      const m = new THREE.Mesh(sg, smat); m.renderOrder = -5; shadowGroup.add(m); sMeshes.push(m);
    };
    for (const g of bGeoms) addShadow(g);
  }
  function applyShadowVisibility() { shadowGroup.visible = shadowsOn && shadowK > 0.002; }

  // ---------- the city after dark: lamp and window light on the ground, lamps along the roads ----------
  {
    const lw = +(opts.lightsPx || (tier === 'high' ? 2048 : tier === 'low' ? 1024 : 1536)), lh = Math.round(lw * (innerExt.y1 - innerExt.y0) / (innerExt.x1 - innerExt.x0));
    // the lights of the blocks made at the start; each later block adds its own when it arrives
    const cvL = paintLights(lw, lh, innerExt, geo, blocksLater.length ? blocks.filter(b => Math.hypot(b.cx, b.cy) < lazyR).flatMap(b => b.arr) : bList);
    const t = new THREE.CanvasTexture(cvL); t.flipY = false; if (blocksLater.length) { lightsCv = cvL; lightsTex = t; }      // row 0 = north, like the rain and flood pictures; the shader reads the red channel
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    tm.lights = performance.now() - tm.t0;
    U.uLights.value = t; U.uLightsDom.value.set(innerExt.x0, innerExt.y0, innerExt.x1 - innerExt.x0, innerExt.y1 - innerExt.y0);
  }
  const lampPos = [], lampK = [];
  const inInner = (x, y) => x > innerExt.x0 && x < innerExt.x1 && y > innerExt.y0 && y < innerExt.y1;
  for (const [key, k, gapIn, gapOut] of [['major', 1, 46, 130], ['minor', 0.55, 78, 0]]) for (const p of geo[key] || []) {
    let carry = 0;
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], ay = p[i - 1], bx = p[i], by = p[i + 1], L = Math.hypot(bx - ax, by - ay); if (!(L > 0)) continue;
      const gap = inInner((ax + bx) / 2, (ay + by) / 2) ? gapIn : gapOut; if (!gap) { carry = 0; continue; }
      let d = gap - carry;
      for (; d <= L; d += gap) { lampPos.push(ax + (bx - ax) * d / L, 11, -(ay + (by - ay) * d / L)); lampK.push(k); }
      carry = L - (d - gap);
    }
  }
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3)); lampGeo.setAttribute('aK', new THREE.Float32BufferAttribute(lampK, 1));
  const lamps = new THREE.Points(lampGeo, new THREE.ShaderMaterial({
    uniforms: { uRain: U.uRain, uRainDom: U.uRainDom, uDusk: U.uDusk, uPx: { value: renderer.getPixelRatio() } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aK; uniform sampler2D uRain; uniform vec4 uRainDom; uniform float uDusk, uPx; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0);
        vec2 ru = (vec2(position.x, -position.z) - uRainDom.xy) / uRainDom.zw; float sh = texture2D(uRain, vec2(ru.x, 1.0 - ru.y)).b;
        float on = max(uDusk, smoothstep(0.4, 0.85, sh) * 0.7); vA = on * aK;
        gl_PointSize = uPx * clamp(5200.0 / -mv.z, 1.3, 7.0) * (0.75 + 0.45*aK);
        gl_Position = on < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.0, 0.76, 0.42) * (0.45 + 1.7*a*a), a * vA); }`,
  }));
  lamps.frustumCulled = false; lamps.renderOrder = 3; lamps.visible = false; scene.add(lamps);
  let rainPeak = 0;

  // ---------- clouds and rain curtains ----------
  const cloudTex = new THREE.CanvasTexture(cloudCanvas()); cloudTex.colorSpace = THREE.SRGBColorSpace;
  const streakTex = new THREE.CanvasTexture(streakCanvas()); streakTex.wrapS = streakTex.wrapT = THREE.RepeatWrapping;
  const storm = { s: null, puffs: [] };
  const MAXP = 220;
  const quad = new THREE.PlaneGeometry(1, 1);
  const cloudGeo = new THREE.InstancedBufferGeometry(); cloudGeo.index = quad.index; cloudGeo.attributes.position = quad.attributes.position; cloudGeo.attributes.uv = quad.attributes.uv;
  const cPos = new Float32Array(MAXP * 4), cMisc = new Float32Array(MAXP * 2);
  cloudGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(cPos, 4)); cloudGeo.setAttribute('iMisc', new THREE.InstancedBufferAttribute(cMisc, 2));
  cloudGeo.instanceCount = 0;
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uTex: { value: cloudTex }, ...THREE.UniformsLib.fog }, fog: true, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 iPos; attribute vec2 iMisc; varying vec2 vUv; varying float vA; varying float vLit; varying vec3 vWorldC; varying float vTop;
      uniform vec3 uSunDir;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vA = iMisc.x; vec3 c = iPos.xyz;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 p = c + (right*position.x + up*position.y*0.62) * iPos.w;
        vLit = clamp(0.5 + 0.5*dot(normalize(right*position.x + up*position.y), uSunDir), 0.0, 1.0); vWorldC = p;
        // from above the cloud thins, so the city under it stays in view with the cloud's shadow on it
        vTop = mix(1.0, 0.34, smoothstep(0.3, 0.75, clamp(normalize(cameraPosition - c).y, 0.0, 1.0)));
        vec4 mvPosition = viewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uTex; uniform vec3 uCloudDark, uCloudLit; uniform float uCamDist, uFlash; uniform vec2 uFlashPos; varying vec2 vUv; varying float vA; varying float vLit; varying vec3 vWorldC; varying float vTop;
      #include <fog_pars_fragment>
      void main(){ float a = texture2D(uTex, vUv).a; if (a < 0.01) discard;
        // storm grey, dark underneath and lighter where the light reaches (the two colours are worked out once per frame)
        vec3 col = mix(uCloudDark, uCloudLit, clamp(pow(vUv.y, 1.4)*1.1 + vLit*0.45 - 0.15, 0.0, 1.0));
        // lightning inside the cloud
        if (uFlash > 0.0) { vec2 fd = vec2(vWorldC.x, -vWorldC.z) - uFlashPos; col += vec3(0.75, 0.84, 1.0) * uFlash * exp(-dot(fd, fd) / 1.1e7) * (0.2 + a*0.9); }
        float dc = length(vWorldC - cameraPosition); float near = smoothstep(0.25, 0.75, dc / max(uCamDist, 1.0));
        gl_FragColor = vec4(col, clamp(a * vA * 1.5, 0.0, 0.66) * near * vTop);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const clouds = new THREE.Mesh(cloudGeo, cloudMat); clouds.frustumCulled = false; clouds.renderOrder = 5; scene.add(clouds);

  const curtGeo = new THREE.InstancedBufferGeometry(); curtGeo.index = quad.index; curtGeo.attributes.position = quad.attributes.position; curtGeo.attributes.uv = quad.attributes.uv;
  const rPos = new Float32Array(MAXP * 4), rMisc = new Float32Array(MAXP * 2);
  curtGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(rPos, 4)); curtGeo.setAttribute('iMisc', new THREE.InstancedBufferAttribute(rMisc, 2));
  curtGeo.instanceCount = 0;
  const curtMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uTex: { value: streakTex }, ...THREE.UniformsLib.fog }, fog: true, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 iPos; attribute vec2 iMisc; varying vec2 vUv; varying float vA; varying float vH; varying float vE; uniform float uTime;
      #include <fog_pars_vertex>
      void main(){ vec3 base = iPos.xyz; float top = iMisc.y;
        vec3 toCam = cameraPosition - base; toCam.y = 0.0; vec3 side = normalize(cross(vec3(0,1,0), normalize(toCam + vec3(1e-3,0,0))));
        vec3 p = base + side*position.x*iPos.w + vec3(0, (position.y + 0.5)*top, 0);
        vUv = vec2(position.x + 0.5 + fract(iPos.x*0.0003), (position.y + 0.5)*top/700.0 + uTime*1.6 + fract(iPos.z*0.0007)); vE = position.x + 0.5; vA = iMisc.x; vH = position.y + 0.5;
        vec4 mvPosition = viewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uTex; uniform vec3 uAmb, uSunCol; uniform float uFlash; varying vec2 vUv; varying float vA; varying float vH; varying float vE;
      #include <fog_pars_fragment>
      void main(){ float s = texture2D(uTex, vUv).a; float edge = smoothstep(0.0, 0.3, vE)*smoothstep(1.0, 0.7, vE);
        float a = (0.05 + s*0.95) * vA * edge * smoothstep(1.0, 0.7, vH) * smoothstep(0.0, 0.08, vH) * 0.5;
        vec3 col = vec3(0.50, 0.57, 0.66) * (uAmb*1.7 + uSunCol*0.3) + vec3(s*0.16) + vec3(0.6, 0.7, 0.95) * uFlash * 0.22;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const curtains = new THREE.Mesh(curtGeo, curtMat); curtains.frustumCulled = false; curtains.renderOrder = 4; scene.add(curtains);

  let truthOn = true;
  function setStorm(s) {
    storm.s = s; storm.puffs = []; gridCache.clear(); lastT = -1;
    let k = 1;
    const r = () => ((k = (k * 16807 + s.seed * 7) % 2147483647) / 2147483647);
    s.cells.forEach((c, ci) => {
      for (let j = 0; j < 22; j++) { const u = r(); storm.puffs.push({ cell: ci, da: (r() - 0.5) * 1.8 * c.sa, dc: (r() - 0.5) * 1.8 * c.sc, alt: 900 + u * 1900, size: 900 + r() * 1300 + u * 600 }); }
    });
    for (let j = 0; j < 20; j++) storm.puffs.push({ cell: -1, da: (r() - 0.5) * 2 * s.strat.sa, dc: (r() - 0.5) * 1.6 * s.strat.sc, alt: 2400 + r() * 700, size: 2200 + r() * 1800 });
  }

  // ---------- glyphs, links, pulses ----------
  const glyphs = new Map();
  const iconTex = {};
  for (const [k, c] of [['camera', PAL.violet], ['gauge', PAL.cyan], ['facility', PAL.jade], ['compute', PAL.gold], ['river', PAL.cyan], ['off', '#6b7688']]) {
    const t = new THREE.CanvasTexture(iconCanvas(k === 'off' ? 'gauge' : k, c)); t.colorSpace = THREE.SRGBColorSpace; iconTex[k] = t;
  }
  const stalkPos = [];
  function addGlyph(id, kind, x, y, h, size = 0.05) {
    const m = new THREE.SpriteMaterial({ map: iconTex[kind], sizeAttenuation: false, depthTest: false, transparent: true });
    const sp = new THREE.Sprite(m); sp.position.copy(W2(x, y, h)); sp.scale.set(size, size, 1); sp.renderOrder = 20;
    sp.userData = { id, kind, x, y, h, size };
    scene.add(sp); glyphs.set(id, sp);
    stalkPos.push(x, 0, -y, x, h, -y);
    return sp;
  }
  const linkMat = new THREE.LineBasicMaterial({ color: new THREE.Color(PAL.gold), transparent: true, opacity: 0.28, depthWrite: false });
  const links = new THREE.LineSegments(new THREE.BufferGeometry(), linkMat); links.renderOrder = 6; scene.add(links);
  const stalks = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })); scene.add(stalks);

  const PULSES = 96;
  const pPos = new Float32Array(PULSES * 3), pCol = new Float32Array(PULSES * 4);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('pcol', new THREE.BufferAttribute(pCol, 4));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute vec4 pcol; varying vec4 vC; uniform float uPx; void main(){ vC = pcol; gl_PointSize = (10.0 + 12.0*pcol.a) * uPx; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC.rgb * (0.6 + 1.4*a*a), a*vC.a); }`,
  });
  const pulsePts = new THREE.Points(pGeo, pMat); pulsePts.frustumCulled = false; pulsePts.renderOrder = 30; scene.add(pulsePts);
  const pulses = [];
  const bez = (a, b, lift, u, out) => {
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, my = Math.max(a.y, b.y) + lift;
    const iu = 1 - u;
    out.set(iu * iu * a.x + 2 * iu * u * mx + u * u * b.x, iu * iu * a.y + 2 * iu * u * my + u * u * b.y, iu * iu * a.z + 2 * iu * u * mz + u * u * b.z);
    return out;
  };
  function pulse(fromId, toId, color = PAL.gold, dur = 1.4) {
    const a = glyphs.get(fromId), b = glyphs.get(toId); if (!a || !b) return;
    if (pulses.length >= PULSES) pulses.shift();
    pulses.push({ a: a.position.clone(), b: b.position.clone(), t: 0, dur, col: new THREE.Color(color) });
  }
  function setLinks(ids, to, on) {
    const pts = [], tmp = new THREE.Vector3();
    const b = glyphs.get(to);
    if (on && b) for (const id of ids) {
      const a = glyphs.get(id); if (!a) continue;
      const lift = a.position.distanceTo(b.position) * 0.12;
      let prev = a.position.clone();
      for (let k = 1; k <= 18; k++) { bez(a.position, b.position, lift, k / 18, tmp); pts.push(prev.x, prev.y, prev.z, tmp.x, tmp.y, tmp.z); prev = tmp.clone(); }
    }
    links.geometry.dispose(); links.geometry = new THREE.BufferGeometry(); links.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }

  // forecast outline (silver, dashed by alternating segments)
  const ghost = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color(PAL.silver), transparent: true, opacity: 0.9, depthTest: false }));
  ghost.renderOrder = 15; scene.add(ghost);
  function setGhost(field, grid, thr) {
    const { x0, y0, x1, y1, nx, ny } = grid, dx = (x1 - x0) / nx, dy = (y1 - y0) / ny, pts = [];
    const v = (i, j) => field[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
    const P = (fx, fy) => [x0 + (fx + 0.5) * dx, y1 - (fy + 0.5) * dy];
    let seg = 0;
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
      const code = (a >= thr) | ((b >= thr) << 1) | ((c >= thr) << 2) | ((d >= thr) << 3);
      if (code === 0 || code === 15) continue;
      const e = [];
      const lerp = (p, q, ip, jp, iq, jq) => { const t = (thr - p) / (q - p); return P(ip + (iq - ip) * t, jp + (jq - jp) * t); };
      if ((a >= thr) !== (b >= thr)) e.push(lerp(a, b, i, j, i + 1, j));
      if ((b >= thr) !== (c >= thr)) e.push(lerp(b, c, i + 1, j, i + 1, j + 1));
      if ((c >= thr) !== (d >= thr)) e.push(lerp(c, d, i + 1, j + 1, i, j + 1));
      if ((d >= thr) !== (a >= thr)) e.push(lerp(d, a, i, j + 1, i, j));
      for (let k = 0; k + 1 < e.length; k += 2) { if ((seg++ % 3) === 2) continue; pts.push(e[k][0], 60, -e[k][1], e[k + 1][0], 60, -e[k + 1][1]); }
    }
    ghost.geometry.dispose(); ghost.geometry = new THREE.BufferGeometry(); ghost.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }

  // ---------- time, sun, rain field ----------
  const gridCache = new Map();
  const rainGrid = (t) => { const k = Math.round(t); if (!gridCache.has(k)) gridCache.set(k, sampleGrid(storm.s, k, RAIN_DOM)); return gridCache.get(k); };
  let lastT = -1, forecastField = null;
  // The light through the day. Night: a deep blue with a faint moon. First and last light: the sky's
  // colour low toward the sun, the lamps going out or coming on. Day: as before. Storm: dark overhead.
  const C3 = (r, g, b) => new THREE.Color(r, g, b);
  const NIGHT_TOP = C3(0.010, 0.018, 0.050), NIGHT_HOR = C3(0.024, 0.038, 0.085), TWI_TOP = C3(0.085, 0.125, 0.30), TWI_HOR = C3(0.46, 0.31, 0.33),
    NIGHT_AMB = C3(0.030, 0.050, 0.110), STORM_TOP = C3(0.06, 0.072, 0.10), STORM_HOR = C3(0.205, 0.23, 0.28), HAZE = C3(0.55, 0.48, 0.40), HORIZON = C3(0.485, 0.434, 0.270);
  const MOON = new THREE.Vector3(Math.sin(4.3) * Math.cos(0.9), Math.sin(0.9), -Math.cos(4.3) * Math.cos(0.9)).normalize();
  const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  // Khronos neutral tone mapping, as three.js applies it in the shaders (NeutralToneMapping), for one colour
  const toneNeutral = (c, exposure = 1) => {
    c.multiplyScalar(exposure);
    const x = Math.min(c.r, c.g, c.b), off = x < 0.08 ? x - 6.25 * x * x : 0.04; c.r -= off; c.g -= off; c.b -= off;
    const peak = Math.max(c.r, c.g, c.b), start = 0.76; if (peak < start) return c;
    const d = 1 - start, np = 1 - d * d / (peak + d - start); c.multiplyScalar(np / peak);
    const g = 1 - 1 / (0.15 * (peak - np) + 1); c.r += (np - c.r) * g; c.g += (np - c.g) * g; c.b += (np - c.b) * g; return c;
  };
  let hazeK = 0;
  function setTime(t) {
    // sun and sky
    const sp = sunPosition(scenarioDate(t)), elD = sp.elevation;
    const el = elD * Math.PI / 180, az = sp.azimuth * Math.PI / 180;
    const sx = Math.sin(az) * Math.cos(el), sy = Math.sin(el), sz = -Math.cos(az) * Math.cos(el);
    const e = Math.max(0, Math.min(1, elD / 35));
    // overcast near the view target
    let over = 0;
    if (storm.s) { const tx = ctrl.target.x, ty = -ctrl.target.z; for (const [dx, dy] of [[0, 0], [3000, 0], [-3000, 0], [0, 3000], [0, -3000]]) over += Math.min(1, rainAt(storm.s, tx + dx, ty + dy, t) / 40) / 5; }
    const warm = 1 - Math.max(0, Math.min(1, (elD - 2) / 22));
    const toTwi = ss(-13, -5, elD), toDay = ss(-3, 9, elD);                       // night → first light → day
    const night = 1 - ss(-9, -1, elD), twi = ss(-12, -3, elD) * (1 - ss(5, 16, elD));
    // the main light: the sun by day, a faint moon at night, neither while one hands over to the other
    const sunI = Math.min(1.35, ss(-2.5, 2, elD) * 0.42 + e * 1.1) * (1 - over * 0.7), moonI = 1 - ss(-11, -5, elD);
    if (sunI <= 0 && moonI > 0) { U.uSunDir.value.copy(MOON); U.uSunCol.value.setRGB(0.075, 0.105, 0.19).multiplyScalar(moonI); }
    else { U.uSunDir.value.set(sx, sy, sz).normalize(); U.uSunCol.value.setRGB(1.0, 0.92 - 0.36 * warm, 0.82 - 0.6 * warm).multiplyScalar(sunI); }
    const dayTop = C3(0.22 + 0.12 * e, 0.38 + 0.16 * e, 0.62 + 0.12 * e).multiplyScalar(0.45 + 0.55 * Math.max(0.15, e));
    const dayHor = C3(0.95, 0.78 - 0.1 * warm, 0.62 - 0.12 * warm).multiplyScalar(0.5 + 0.5 * Math.max(0.2, e));
    const dim = Math.max(0.2, toDay), ov = Math.min(1, over * 1.7);
    U.uSkyTop.value.copy(NIGHT_TOP).lerp(TWI_TOP, toTwi).lerp(dayTop, toDay).lerp(STORM_TOP.clone().multiplyScalar(dim), ov * 0.85);
    U.uSkyHor.value.copy(NIGHT_HOR).lerp(TWI_HOR, toTwi).lerp(dayHor, toDay).lerp(STORM_HOR.clone().multiplyScalar(dim), ov * 0.8);
    // bad air: a warm veil low in the sky and over the far city, by day only
    U.uSkyHor.value.lerp(HAZE, 0.55 * hazeK * toDay);
    U.uGlowDir.value.set(sx, 0, sz).normalize();
    U.uGlowCol.value.setRGB(1.0, 0.40, 0.12).multiplyScalar(0.8 * twi * (1 - over));
    U.uAmb.value.copy(U.uSkyTop.value).lerp(U.uSkyHor.value, 0.5 - 0.24 * twi).multiplyScalar(0.62 + 0.3 * twi * (1 - toDay)).lerp(NIGHT_AMB, night * 0.85);
    U.uDusk.value = Math.max(0, Math.min(1, (6 - elD) / 8));
    U.uNight.value = night; U.uTwi.value = twi;
    // shadows need the sun itself: none under the moon, and they fade in over the first 6 degrees of elevation
    shadowK = (sunI <= 0 && moonI > 0) ? 0 : ss(0.3, 6, elD); SHADOW.uShadowK.value = shadowK; applyShadowVisibility();
    // the storm clouds' two colours: dark underneath, and where the light reaches, greyer than the sun's own colour
    const sg = (U.uSunCol.value.r + U.uSunCol.value.g + U.uSunCol.value.b) / 3, sc = U.uSunCol.value, am = U.uAmb.value;
    U.uCloudDark.value.setRGB(0.05 * am.r * 1.6 * 0.86, 0.065 * am.g * 1.6 * 0.93, 0.09 * am.b * 1.6 * 1.08);
    U.uCloudLit.value.setRGB(0.80 * (am.r * 1.05 + (0.3 * sc.r + 0.7 * sg * 0.8) * 0.8) * 0.86, 0.82 * (am.g * 1.05 + (0.3 * sc.g + 0.7 * sg * 0.88) * 0.8) * 0.93, 0.86 * (am.b * 1.05 + (0.3 * sc.b + 0.7 * sg) * 0.8) * 1.08);
    // the golden hour: the sun is up and low; the picture is exposed a little longer, as an eye or a camera would
    const gold = twi * ss(-2, 3, elD) * (1 - ov);
    U.uGold.value = gold; renderer.toneMappingExposure = 1 + 0.45 * gold;
    // the far city fades into the sky's own colour at the horizon: the same tone curve the sky is drawn with
    const fc = scene.fog.color.copy(U.uSkyHor.value); fc.r += U.uGlowCol.value.r * 0.4; fc.g += U.uGlowCol.value.g * 0.4; fc.b += U.uGlowCol.value.b * 0.4;
    toneNeutral(fc, renderer.toneMappingExposure).convertLinearToSRGB();
    // the far land beyond the map takes the same light
    const hl = Math.max(U.uSunDir.value.y, 0) * 0.95, hc = horizon.material.color;
    hc.copy(U.uSunCol.value).multiplyScalar(hl).add(U.uAmb.value).multiplyScalar(0.69).multiply(HORIZON);
    lamps.visible = U.uDusk.value > 0 || rainPeak > 8;
    if (!storm.s || Math.round(t) === lastT) return;
    lastT = Math.round(t);
    const N0 = RAIN_DOM.nx * RAIN_DOM.ny;
    const now = truthOn ? rainGrid(t) : new Float32Array(N0);
    const N = RAIN_DOM.nx * RAIN_DOM.ny, wet = new Float32Array(N);
    for (let k = 0; k <= 40; k += 2) { if (!truthOn || t - k < 0) break; const g = rainGrid(t - k), w = Math.exp(-k / 14) * 2; for (let i = 0; i < N; i++) wet[i] += g[i] * w; }
    rainPeak = 0;
    for (let i = 0; i < N; i++) {
      if (now[i] > rainPeak) rainPeak = now[i];
      rainData[i * 4] = Math.min(255, now[i] * 2.55);
      rainData[i * 4 + 1] = Math.min(255, wet[i] * 0.35);
      rainData[i * 4 + 2] = Math.min(255, Math.sqrt(now[i] / 60) * 230);
      rainData[i * 4 + 3] = forecastField ? Math.min(255, forecastField[i] * 2.55) : 0;
      U.uGhost.value = forecastField ? 1 : 0;
    }
    rainTex.needsUpdate = true;
    lamps.visible = U.uDusk.value > 0 || rainPeak > 8;
  }

  // bad air as a veil, 0..1; by day only (setTime applies it with the sun in mind)
  function setHaze(k) { k = Math.max(0, Math.min(1, +k || 0)); if (Math.abs(k - hazeK) < 0.004) return; hazeK = k; setTime(simT); }
  // lightning: one short double flash of cold light around (x, y), strength 0..1. Nothing with reduced motion.
  const look = { onFlash: null };
  let flashAt = -1e9, flashK = 0, flashLook = 0, flashGap = 2500;
  function flash(k = 1, x, y) {
    if (opts.reducedMotion) return false;
    flashAt = performance.now(); flashK = Math.max(0.2, Math.min(1, +k || 1));
    U.uFlashPos.value.set(x ?? ctrl.target.x, y ?? -ctrl.target.z);
    if (typeof look.onFlash === 'function') { try { look.onFlash(flashK); } catch (e) { /* the listener's problem */ } }
    return true;
  }
  function stepFlash(now) {
    const a = now - flashAt;
    U.uFlash.value = a < 140 ? flashK * (a < 45 ? 1 : a < 75 ? 0.2 : a < 105 ? 0.7 : 0.7 * (1 - (a - 105) / 35)) : 0;
    if (opts.reducedMotion || !truthOn || !storm.s || now < flashLook) return;
    flashLook = now + 600;
    // heavy rain somewhere in view? strike there, a few seconds apart
    const tx = ctrl.target.x, ty = -ctrl.target.z, r = Math.min(9000, ctrl.dist * 0.45); let best = 0, bx = tx, by = ty;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) { const v = rainAt(storm.s, tx + dx * r, ty + dy * r, simT); if (v > best) { best = v; bx = tx + dx * r; by = ty + dy * r; } }
    if (best >= 25 && now - flashAt > flashGap) { flash(0.5 + 0.5 * Math.random(), bx + (Math.random() - 0.5) * r * 0.6, by + (Math.random() - 0.5) * r * 0.6); flashGap = 4000 + Math.random() * 5000; }
  }

  function updateStormMeshes(t) {
    stepFlash(performance.now());
    if (!storm.s || !truthOn) { cloudGeo.instanceCount = 0; curtGeo.instanceCount = 0; return; }
    const s = storm.s, along0 = s.v * (t - s.tArrive);
    let n = 0, m = 0;
    for (const p of storm.puffs) {
      let cx, cy, amp;
      if (p.cell >= 0) {
        const c = s.cells[p.cell];
        const a = along0 + c.along + c.surge * t + p.da, cc = c.across + c.drift * t + p.dc;
        cx = s.ux * a + s.nx * cc; cy = s.uy * a + s.ny * cc;
      } else {
        const a = along0 - s.strat.behind + p.da, cc = s.offset + p.dc;
        cx = s.ux * a + s.nx * cc; cy = s.uy * a + s.ny * cc;
      }
      amp = rainAt(s, cx, cy, t);
      const vis = Math.min(1, amp / 30);
      if (vis < 0.04) continue;
      cPos.set([cx, p.alt, -cy, p.size * (0.7 + 0.5 * vis)], n * 4); cMisc.set([vis * 0.75, 0], n * 2); n++;
      if (amp > 5 && p.cell >= 0 && m < MAXP) { rPos.set([cx, 0, -cy, p.size * 0.8], m * 4); rMisc.set([Math.min(1, amp / 45), p.alt - p.size * 0.15], m * 2); m++; }
    }
    cloudGeo.instanceCount = n; cloudGeo.attributes.iPos.needsUpdate = true; cloudGeo.attributes.iMisc.needsUpdate = true;
    curtGeo.instanceCount = m; curtGeo.attributes.iPos.needsUpdate = true; curtGeo.attributes.iMisc.needsUpdate = true;
  }

  // ---------- camera control ----------
  const ctrl = { target: new THREE.Vector3(-1500, 0, 200), dist: 10500, az: 0.5, el: 0.52, anim: null };
  const MIN = opts.minDist || 600, MAXD = opts.maxDist || 60000, BX = 0.5 * (outerExt.x0 + outerExt.x1), BY = 0.5 * (outerExt.y0 + outerExt.y1), BW = 0.42 * (outerExt.x1 - outerExt.x0), BH = 0.42 * (outerExt.y1 - outerExt.y0);
  const clampCtrl = () => {
    ctrl.dist = Math.max(MIN, Math.min(MAXD, ctrl.dist)); ctrl.el = Math.max(0.08, Math.min(1.45, ctrl.el));
    ctrl.target.x = Math.max(BX - BW, Math.min(BX + BW, ctrl.target.x)); ctrl.target.z = Math.max(-BY - BH, Math.min(-BY + BH, ctrl.target.z));
  };
  function applyCam() {
    clampCtrl();
    const ce = Math.cos(ctrl.el);
    camera.position.set(ctrl.target.x + ctrl.dist * Math.sin(ctrl.az) * ce, ctrl.target.y + ctrl.dist * Math.sin(ctrl.el), ctrl.target.z + ctrl.dist * Math.cos(ctrl.az) * ce);
    camera.lookAt(ctrl.target);
    scene.fog.near = ctrl.dist * 1.3; scene.fog.far = ctrl.dist * 7 + 20000;
  }
  function flyTo(pose, ms = 1600) {
    glide = null; zoomV = 0;
    if (opts.reducedMotion || ms <= 0) { Object.assign(ctrl, { target: new THREE.Vector3(pose.x, 0, -pose.y), dist: pose.dist, az: pose.az, el: pose.el }); ctrl.anim = null; applyCam(); return; }
    // turn the short way round
    let az = pose.az; while (az - ctrl.az > Math.PI) az -= 2 * Math.PI; while (az - ctrl.az < -Math.PI) az += 2 * Math.PI;
    ctrl.anim = { t0: performance.now(), ms, from: { tx: ctrl.target.x, tz: ctrl.target.z, dist: ctrl.dist, az: ctrl.az, el: ctrl.el }, to: { tx: pose.x, tz: -pose.y, dist: pose.dist, az, el: pose.el } };
  }
  function stepAnim(now) {
    const A = ctrl.anim; if (!A) return;
    let u = Math.min(1, (now - A.t0) / A.ms); const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const L = (a, b) => a + (b - a) * e;
    ctrl.target.set(L(A.from.tx, A.to.tx), 0, L(A.from.tz, A.to.tz));
    ctrl.dist = Math.exp(L(Math.log(A.from.dist), Math.log(A.to.dist))); ctrl.az = L(A.from.az, A.to.az); ctrl.el = L(A.from.el, A.to.el);
    if (u >= 1) ctrl.anim = null;
  }
  // gestures. One finger pans and the ground stays under it; let go while moving and the map glides on.
  // Two fingers: pinch zooms and twist turns about the point between them (the map follows the fingers),
  // or both fingers up/down tilt. Hold still: opts.onHold. Mouse: drag pans, right-drag (or shift-drag)
  // turns and tilts, the wheel zooms toward the cursor. A tap is one finger, down and up, nothing else.
  const ptrs = new Map(); let gest = null, moved = 0, downAt = 0, multi = false, holdT = 0, vel = [], glide = null, zoomV = 0, zoomAt = null, push = 0, pushed = false, lastWheel = 0;
  const ray = new THREE.Raycaster(), nd2 = new THREE.Vector2();
  const groundAt = (cx, cy) => {
    const r = canvas.getBoundingClientRect(); nd2.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(nd2, camera);
    const t = -ray.ray.origin.y / ray.ray.direction.y; if (!(t > 0) || t > ctrl.dist * 12) return null;
    return ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
  };
  const sync = () => { applyCam(); camera.updateMatrixWorld(); };
  // move the map so ground point g0 sits under screen point (cx, cy)
  const pin = (g0, cx, cy) => { if (!g0) return; sync(); const g = groundAt(cx, cy); if (g) { ctrl.target.x += g0.x - g.x; ctrl.target.z += g0.z - g.z; } };
  const atLimit = f => {
    if (f < 1 && ctrl.dist <= MIN * 1.01) { push -= Math.log(f); if (push > 0.45 && !pushed) { pushed = true; return true; } }
    else if (f > 1) { push = 0; pushed = false; }
    return false;
  };
  // the far limit (opts.maxDist): keep pulling out past it and opts.onZoomOutLimit is told, once per pull
  let pushOut = 0, pushedOut = false;
  const atFar = f => {
    if (f > 1 && ctrl.dist >= MAXD * 0.99) { pushOut += Math.log(f); if (pushOut > 0.45 && !pushedOut) { pushedOut = true; return true; } }
    else if (f < 1) { pushOut = 0; pushedOut = false; }
    return false;
  };
  function zoomAbout(cx, cy, f) {
    sync(); const g0 = groundAt(cx, cy), lim = atLimit(f), far = atFar(f);
    ctrl.dist *= f; pin(g0, cx, cy);
    if (lim && opts.onZoomLimit) opts.onZoomLimit(cx, cy);
    if (far && opts.onZoomOutLimit) opts.onZoomOutLimit();
  }
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button });
    ctrl.anim = null; glide = null; zoomV = 0; clearTimeout(holdT);
    if (ptrs.size === 1) {
      moved = 0; downAt = performance.now(); multi = false; push = 0; pushed = false; pushOut = 0; pushedOut = false; vel = [];
      const turn = e.button === 2 || (e.pointerType === 'mouse' && e.shiftKey);
      sync(); gest = { kind: turn ? 'turn' : 'pan', g0: groundAt(e.clientX, e.clientY), x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
      if (!turn && opts.onHold) holdT = setTimeout(() => { if (gest && gest.kind === 'pan' && ptrs.size === 1 && moved < 8 && opts.onHold(gest.x0, gest.y0) !== false) { gest = { kind: 'hold' }; multi = true; } }, 420);
    } else {
      multi = true; if (gest && gest.kind === 'hold' && opts.onHoldEnd) opts.onHoldEnd(true);
      const [a, b] = [...ptrs.values()]; sync();
      gest = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), my: (a.y + b.y) / 2, a0: { ...a }, b0: { ...b }, mode: opts.twoFingerModes ? null : 'all' };
      gest.d0 = gest.d; gest.g0 = groundAt((a.x + b.x) / 2, (a.y + b.y) / 2);
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    const p = ptrs.get(e.pointerId); moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y); p.x = e.clientX; p.y = e.clientY;
    if (!gest) return;
    if (gest.kind === 'hold') { if (opts.onHoldMove) opts.onHoldMove(e.clientX, e.clientY); return; }
    if (gest.kind === 'pan') {
      if (moved >= 8) clearTimeout(holdT);
      if (gest.g0) pin(gest.g0, e.clientX, e.clientY);
      vel.push({ t: performance.now(), x: ctrl.target.x, z: ctrl.target.z }); if (vel.length > 8) vel.shift();
    }
    else if (gest.kind === 'turn') { ctrl.az -= (e.clientX - gest.x) * 0.006; ctrl.el += (e.clientY - gest.y) * 0.004; gest.x = e.clientX; gest.y = e.clientY; }
    else if (gest.kind === 'pinch' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (!gest.mode) {
        const ay = a.y - gest.a0.y, by = b.y - gest.b0.y, ax = a.x - gest.a0.x, bx = b.x - gest.b0.x, dd = Math.abs(d - gest.d0);
        const vy = Math.abs(ay) + Math.abs(by), hx = Math.abs(ax) + Math.abs(bx);
        if (vy + hx > 14) gest.mode = Math.sign(ay) === Math.sign(by) && vy > 2 * hx && dd < 0.3 * vy + 6 ? 'tilt' : 'turn';
      }
      if (gest.mode === 'tilt' || gest.mode === 'all') ctrl.el += (my - gest.my) * (gest.mode === 'tilt' ? 0.006 : 0.004);
      if (gest.mode === 'turn' || gest.mode === 'all') {
        const f = gest.d / Math.max(10, d), lim = atLimit(f), far = atFar(f);
        let da = ang - gest.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        ctrl.dist *= f; ctrl.az += da;                       // clockwise fingers turn the map clockwise
        if (gest.mode === 'turn') pin(gest.g0, mx, my);
        if (lim && opts.onZoomLimit) opts.onZoomLimit(mx, my);
        if (far && opts.onZoomOutLimit) opts.onZoomOutLimit();
      }
      gest.d = d; gest.ang = ang; gest.my = my;
    }
  });
  const end = (e, cancelled) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    ptrs.delete(e.pointerId); clearTimeout(holdT);
    const g = gest; gest = null;
    if (g && g.kind === 'hold') { if (opts.onHoldEnd) opts.onHoldEnd(!!cancelled); }
    else if (!cancelled && !multi && ptrs.size === 0 && g && g.kind === 'pan') {
      if (moved < 10 && performance.now() - downAt < 450) { if (opts.onTap) opts.onTap(e.clientX, e.clientY); }
      else if (!opts.reducedMotion && vel.length > 2) {
        const now = performance.now(), a = vel.find(v => now - v.t < 160) || vel[vel.length - 1], z = vel[vel.length - 1], dt = Math.max(16, z.t - a.t) / 1000;
        const vx = (z.x - a.x) / dt, vz = (z.z - a.z) / dt;
        if (now - z.t < 110 && Math.hypot(vx, vz) > ctrl.dist * 0.12) glide = { vx, vz };   // a finger that stopped before lifting leaves the map where it is
      }
    }
    if (ptrs.size === 1) { const [q] = [...ptrs.values()]; sync(); gest = { kind: 'pan', g0: groundAt(q.x, q.y), x: q.x, y: q.y, x0: q.x, y0: q.y }; vel = []; }
  };
  canvas.addEventListener('pointerup', e => end(e, false)); canvas.addEventListener('pointercancel', e => end(e, true));
  canvas.addEventListener('lostpointercapture', e => end(e, true));
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); ctrl.anim = null; glide = null;
    const now = performance.now(); if (now - lastWheel > 700) { push = 0; pushed = false; pushOut = 0; pushedOut = false; } lastWheel = now;
    const dy = (e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY) * (e.ctrlKey ? 0.011 : 0.0015);   // a trackpad pinch arrives as ctrl + wheel
    zoomV += Math.max(-0.6, Math.min(0.6, dy)); zoomAt = { x: e.clientX, y: e.clientY };
    if (opts.reducedMotion) stepMove(1);
  }, { passive: false });
  // the wheel's zoom eased over a few frames, and the glide after a flick
  function stepMove(dt) {
    if (zoomAt && Math.abs(zoomV) > 1e-4) { const part = opts.reducedMotion ? zoomV : zoomV * Math.min(1, dt * 14); zoomV -= part; zoomAbout(zoomAt.x, zoomAt.y, Math.exp(part)); }
    if (glide) { ctrl.target.x += glide.vx * dt; ctrl.target.z += glide.vz * dt; const k = Math.exp(-4.5 * dt); glide.vx *= k; glide.vz *= k; if (Math.hypot(glide.vx, glide.vz) < ctrl.dist * 0.02) glide = null; }
  }

  // ---------- picking and projection ----------
  const v3 = new THREE.Vector3();
  function project(x, y, h = 0) {
    v3.copy(W2(x, y, h)).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: (v3.x + 1) / 2 * r.width, y: (1 - v3.y) / 2 * r.height, on: v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2 };
  }
  function pickGlyph(cx, cy, radius = 30) {
    const r = canvas.getBoundingClientRect(); let best = null, bd = radius;
    for (const [id, sp] of glyphs) {
      if (!sp.visible) continue;
      const p = project(sp.userData.x, sp.userData.y, sp.userData.h); if (!p.on) continue;
      const d = Math.hypot(p.x - (cx - r.left), p.y - (cy - r.top)); if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  function pickGround(cx, cy) { const g = groundAt(cx, cy); return g ? { x: g.x, y: -g.z } : null; }
  // the line of sight through a screen point: where it starts and which way it goes (scene coordinates, y up)
  function pickRay(cx, cy) { const r = canvas.getBoundingClientRect(); nd2.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(nd2, camera); const o = ray.ray.origin, d = ray.ray.direction; return { ox: o.x, oy: o.y, oz: o.z, dx: d.x, dy: d.y, dz: d.z }; }

  // ---------- frame ----------
  let simT = 0, lastFrame = performance.now(), fps = 60, frames = 0, fpsT = performance.now(), lastBlock = 0;
  let occ = { right: 0, bottom: 0, left: 0, top: 0 };
  function resize() {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    const vw = r.width - occ.right - occ.left, vh = r.height - occ.bottom - occ.top;
    const fw = r.width + occ.right + occ.left, fh = r.height + occ.bottom + occ.top;
    camera.aspect = fw / Math.max(1, fh);
    camera.fov = vw / Math.max(1, vh) < 0.8 ? 58 : vw / Math.max(1, vh) < 1.2 ? 50 : 40;
    // centre the view in the part of the screen the panels leave open
    if (fw !== r.width || fh !== r.height) camera.setViewOffset(fw, fh, occ.right, occ.bottom, r.width, r.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix(); pMat.uniforms.uPx.value = renderer.getPixelRatio();
  }
  function setOcclusion(right, bottom, left = 0, top = 0) {
    if (Math.abs(right - occ.right) < 2 && Math.abs(bottom - occ.bottom) < 2 && Math.abs(left - occ.left) < 2 && Math.abs(top - occ.top) < 2) return;
    occ = { right, bottom, left, top }; resize();
  }
  function frame(now = performance.now()) {
    const dt = Math.min(0.1, (now - lastFrame) / 1000); lastFrame = now;
    U.uTime.value += opts.reducedMotion ? 0 : dt;
    stepAnim(now); stepMove(dt); applyCam(); U.uCamDist.value = ctrl.dist;
    updateStormMeshes(simT);
    // pulses
    const tmp = new THREE.Vector3(); let n = 0;
    for (let i = pulses.length - 1; i >= 0; i--) { const p = pulses[i]; p.t += dt / p.dur; if (p.t >= 1) pulses.splice(i, 1); }
    for (const p of pulses) {
      if (n >= PULSES) break;
      bez(p.a, p.b, p.a.distanceTo(p.b) * 0.12, p.t, tmp); pPos.set([tmp.x, tmp.y, tmp.z], n * 3);
      pCol.set([p.col.r, p.col.g, p.col.b, Math.sin(Math.PI * p.t) * 0.9 + 0.1], n * 4); n++;
    }
    pGeo.setDrawRange(0, n); pGeo.attributes.position.needsUpdate = true; pGeo.attributes.pcol.needsUpdate = true;
    // glyph breathing
    for (const [, sp] of glyphs) { const s = sp.userData.size * (sp.userData.pulse ? 1 + 0.18 * Math.sin(now / 180) : 1) * (sp.userData.sel ? 1.35 : 1); sp.scale.set(s, s, 1); }
    // with { lod: metres }: a block of buildings farther than that from the camera is drawn as roofs plus the walls of
    // tall buildings (a low wall is under two pixels there), and its shadows are left out beyond 1.6 times that
    if (blocksLater.length && now - lastBlock > 30) { addBlock(blocksLater.shift()); lastBlock = performance.now(); }
    if (lightsDirty && (now - lightsUp > 500 || !blocksLater.length)) { lightsTex.needsUpdate = true; lightsDirty = false; lightsUp = now; }
    if (opts.lod) {
      const cp = camera.position, nearD = +opts.lod > 1 ? +opts.lod : 6000;
      for (let i = 0; i < bGeoms.length; i++) {
        const g = bGeoms[i], bs = g.boundingSphere, d = Math.hypot(cp.x - bs.center.x, cp.y - bs.center.y, cp.z - bs.center.z) - bs.radius;
        const n = d < nearD ? g.index.count : g.userData.farCount;
        g.setDrawRange(0, n); bMeshes[i].material = d < nearD ? bmat : bmatFar;
        if (sMeshes[i]) { sMeshes[i].geometry.setDrawRange(0, n); sMeshes[i].visible = d < nearD * 1.6; }
      }
    }
    renderer.render(scene, camera);
    frames++; if (now - fpsT > 1000) { fps = frames * 1000 / (now - fpsT); frames = 0; fpsT = now; }
  }

  stalks.geometry.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  function finishGlyphs() {
    stalkPos.length = 0; for (const [, g] of glyphs) { const u = g.userData; if (u.id !== '_preview') stalkPos.push(u.x, 0, -u.y, u.x, u.h, -u.y); }
    stalks.geometry.dispose(); stalks.geometry = new THREE.BufferGeometry(); stalks.geometry.setAttribute('position', new THREE.Float32BufferAttribute(stalkPos, 3));
  }
  function removeGlyph(id) { const g = glyphs.get(id); if (!g) return; scene.remove(g); g.material.dispose(); glyphs.delete(id); finishGlyphs(); }
  function moveGlyph(id, x, y) { const g = glyphs.get(id); if (!g) return; g.position.copy(W2(x, y, g.userData.h)); g.userData.x = x; g.userData.y = y; finishGlyphs(); }

  resize(); applyCam();
  // forget how far a person has pushed against either zoom limit (the city page calls this when the region view closes)
  const resetLimit = () => { push = 0; pushed = false; pushOut = 0; pushedOut = false; };
  return { resetLimit,
    renderer, scene, camera, ctrl, U,
    // the look: setHaze(0..1) veils the day sky when the air is bad; flash(strength 0..1, x, y) is one stroke of
    // lightning (they also come by themselves in heavy rain); onFlash, when set, is called with each stroke's strength
    setHaze, flash, get onFlash() { return look.onFlash; }, set onFlash(f) { look.onFlash = f; },
    get fps() { return fps; }, timing: tm, get blocksWaiting() { return blocksLater.length; },
    buildingCount: bList.length,
    setStorm, setTime(t) { simT = t; setTime(t); },
    setForecast(field) { forecastField = field; lastT = -1; setTime(simT); },
    setGhost, clearGhost() { ghost.geometry.dispose(); ghost.geometry = new THREE.BufferGeometry(); },
    setFlood(mask, onBuildings) { U.uFloodB.value = mask && onBuildings ? 1 : 0; if (!mask) { U.uFloodOn.value = 0; return; } for (let i = 0; i < mask.length; i++) floodData[i] = mask[i] ? 255 : 0; floodTex.needsUpdate = true; U.uFloodOn.value = 1; },
    setRise(v) { U.uRise.value = v; },
    // building shadows exist only when the world was made with { shadows: true } (the context then has a stencil buffer)
    setShadows(on) { if (!opts.shadows) return false; shadowsOn = !!on; applyShadowVisibility(); return shadowsOn; },
    get shadows() { return !!opts.shadows && shadowsOn; },
    setSelect(x, y, r) { U.uSel.value.set(x, y, r || -1); },
    addGlyph, finishGlyphs, removeGlyph, moveGlyph, glyph: id => glyphs.get(id), glyphs, setLinks, pulse,
    setTruth(v) { truthOn = !!v; lastT = -1; setTime(simT); }, get truth() { return truthOn; },
    setGlyphState(id, st) { const g = glyphs.get(id); if (!g) return; Object.assign(g.userData, st); if ('off' in st) g.material.map = st.off ? iconTex.off : iconTex[g.userData.kind]; g.material.opacity = st.off ? 0.55 : 1; },
    flyTo, project, pickGlyph, pickGround, pickRay, resize, frame, setOcclusion, zoomAbout,
    get busy() { return ptrs.size > 0; },
    innerCanvas: innerCv, innerExt,
  };
}
