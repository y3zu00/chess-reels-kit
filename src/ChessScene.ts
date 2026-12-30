// The 3D set and its renderer. Each frame is the average of many jittered samples, so depth of field, soft shadows,
// ambient occlusion, motion blur and edges are all real rather than faked in post.
import * as THREE from "three";
import brand from "../brand.json";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { Anim, FOV, SCREEN_LIFT, clamp, ramp, smooth, sq, world } from "./anim";
import { PLAIN } from "./Plain";
import type { Timeline, Tone } from "./types";

// The dome light is one random direction per sample, so it must be diffuse only: its highlights would show as specks.
// The shader tells it apart by its colour: a light that's bluer than it is red gets no highlights. The rim light is a
// little blue too, so it only brightens edges, which is how it's meant to look.
{
  const key = "lights_physical_pars_fragment", chunk = THREE.ShaderChunk[key], mask = "step( directLight.color.b, directLight.color.r ) * ";
  const out = chunk
    .replace("clearcoatSpecularDirect += ccIrradiance * BRDF", `clearcoatSpecularDirect += ${mask}ccIrradiance * BRDF`)
    .replace("reflectedLight.directSpecular += irradiance * specularBRDF", `reflectedLight.directSpecular += ${mask}irradiance * specularBRDF`);
  if (out.split(mask).length !== 3 && !chunk.includes(mask)) throw new Error("three's light shader changed: update the dome light patch");
  THREE.ShaderChunk[key] = out.split(mask).length === 3 ? out : chunk;
}

const SCALE = 1 / 0.057888; // the model's square, in metres, becomes 1 unit
export const BRAND = brand.colors;
export const TONES: Record<Tone, string> = { white: BRAND.you, black: BRAND.them, danger: BRAND.danger, last: BRAND.lastMove, trail: "#f08c1a" };
const lin = (hex: string) => new THREE.Color(hex);
const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** the board, in squares: the printed top runs out to TOP, then a rounded crest, an angled edge out to EDGE, and straight
 *  sides H down to the table. The print texture covers ±PRINT. */
const H = 0.95, TOP = 4.45, EDGE = 4.75, PRINT = 4.68, BORDER = [4.05, TOP];
const NODE: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

export class ChessScene {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam: THREE.PerspectiveCamera;
  private key = new THREE.DirectionalLight("#fff3e4", 2.6);
  private dome = new THREE.DirectionalLight("#f3f6ff", 1.75);
  private pieces = new Map<string, { group: THREE.Group; mats: THREE.MeshPhysicalMaterial[]; base: THREE.Color[] }>();
  private squares = new Map<string, { mat: THREE.MeshPhysicalMaterial; base: THREE.Color }>();
  private ribbons: { mesh: THREE.Mesh; ghost: THREE.Mesh; mat: THREE.ShaderMaterial; gmat: THREE.ShaderMaterial; show: (t: number) => { p: number; a: number } }[] = [];
  private rings: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; strong: boolean }[] = [];
  private confetti?: THREE.InstancedMesh;
  /** the floor's shader, for its twinkle clock */
  private floor?: THREE.ShaderMaterial;
  private sampleRT: THREE.WebGLRenderTarget;
  private acc: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private bloom: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private addQuad: FullScreenQuad;
  private brightQuad: FullScreenQuad;
  private blurQuad: FullScreenQuad;
  private outQuad: FullScreenQuad;

  static async load(canvas: HTMLCanvasElement, w: number, h: number, anim: Anim, url: (p: string) => string, labelFont: string) {
    const s = new ChessScene(canvas, w, h, anim);
    await s.build(anim.tl, url, labelFont);
    return s;
  }

  private constructor(canvas: HTMLCanvasElement, private w: number, private h: number, private anim: Anim) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.r.setPixelRatio(1);
    this.r.setSize(w, h, false);
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.toneMapping = THREE.NoToneMapping;
    this.cam = new THREE.PerspectiveCamera(FOV, w / h, 1, 120);
    const ht = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.sampleRT = new THREE.WebGLRenderTarget(w, h, { ...ht, samples: 4 });
    const ft = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    this.acc = [new THREE.WebGLRenderTarget(w, h, ft), new THREE.WebGLRenderTarget(w, h, ft)];
    const [bw, bh] = [Math.round(w / 4), Math.round(h / 4)];
    this.bloom = [new THREE.WebGLRenderTarget(bw, bh, { ...ht, depthBuffer: false }), new THREE.WebGLRenderTarget(bw, bh, { ...ht, depthBuffer: false })];
    const vs = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
    const quad = (fs: string, uniforms: Record<string, THREE.IUniform>) =>
      new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: "varying vec2 vUv;\n" + fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false }));
    this.addQuad = quad("uniform sampler2D a, b; uniform float k; void main(){ vec3 s = min(texture2D(b, vUv).rgb, vec3(6.)); gl_FragColor = vec4(texture2D(a, vUv).rgb + s * k, 1.); }",
      { a: { value: null }, b: { value: null }, k: { value: 1 } });
    this.brightQuad = quad(`uniform sampler2D a; uniform vec2 px; void main(){
      vec3 c = vec3(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) c += texture2D(a, vUv + (vec2(x,y)-1.5)*px).rgb; c /= 16.;
      float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.75, 1.6, l), 1.); }`, { a: { value: null }, px: { value: new THREE.Vector2(1 / w, 1 / h) } });
    this.blurQuad = quad(`uniform sampler2D a; uniform vec2 dir; void main(){ vec3 c = vec3(0.); float s = 0.;
      for(int i=-14;i<=14;i++){ float f = exp(-float(i*i)/70.); c += texture2D(a, vUv + dir*float(i)).rgb*f; s += f; } gl_FragColor = vec4(c/s, 1.); }`, { a: { value: null }, dir: { value: new THREE.Vector2() } });
    this.outQuad = quad(`uniform sampler2D a, b; uniform vec2 res; uniform float exposure, grey;
      vec3 neutral(vec3 color){ // Khronos PBR neutral: keeps the highlight colours true
        const float startCompression = 0.8 - 0.04; const float desaturation = 0.15;
        float x = min(color.r, min(color.g, color.b)); float offset = x < 0.08 ? x - 6.25*x*x : 0.04; color -= offset;
        float peak = max(color.r, max(color.g, color.b)); if (peak < startCompression) return color;
        float d = 1. - startCompression; float newPeak = 1. - d*d/(peak + d - startCompression); color *= newPeak/peak;
        float g = 1. - 1./(desaturation*(peak - newPeak) + 1.); return mix(color, vec3(newPeak), g); }
      void main(){
        vec3 c = texture2D(a, vUv).rgb + texture2D(b, vUv).rgb * .22; c *= exposure;
        vec2 q = vUv - vec2(.5,.52); float v = smoothstep(.98, .28, length(q*vec2(.92,.86))); c *= mix(.7, 1., v);
        c = neutral(c);
        c = mix(vec3(1.055)*pow(c, vec3(1./2.4)) - .055, c*12.92, vec3(lessThanEqual(c, vec3(.0031308))));
        c = mix(c, c*c*(3.-2.*c), .22); // gentle contrast
        c = mix(c, vec3(dot(c, vec3(.2126,.7152,.0722))) * vec3(.96,1.,1.04), grey);
        float n = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); c += (n-.5)/255.;
        gl_FragColor = vec4(c, 1.); }`, { a: { value: null }, b: { value: null }, res: { value: new THREE.Vector2(w, h) }, exposure: { value: 0.96 }, grey: { value: 0 } });
  }

  private async build(tl: Timeline, url: (p: string) => string, labelFont: string) {
    const tex = new THREE.TextureLoader(), gltf = new GLTFLoader(), hdr = new HDRLoader();
    const aniso = this.r.capabilities.getMaxAnisotropy();
    const [env, set, logo] = await Promise.all([hdr.loadAsync(url("hdri/lythwood_room.hdr")), gltf.loadAsync(url("models/chess_set/chess_set.gltf")), tex.loadAsync(url(brand.logo))] as const);

    env.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromEquirectangular(env).texture;
    this.scene.environmentIntensity = 0.26;
    this.scene.environmentRotation.set(0, 2.2, 0);
    const plain = tl.look === "plain";
    this.scene.background = lin(plain ? PLAIN.bg : BRAND.bg);

    // ---- lights: jittered per sample in render()
    for (const [l, size, ext] of [[this.key, 2048, 12], [this.dome, 1024, 14]] as const) {
      l.castShadow = true; l.shadow.mapSize.set(size, size);
      Object.assign(l.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 70 });
      l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; l.shadow.radius = 1;
      this.scene.add(l, l.target);
    }
    const rim = new THREE.DirectionalLight(BRAND.rimLight, 0.55);
    rim.position.set(7, 7, -16);
    this.scene.add(rim, rim.target);

    // ---- the floor: the site's backdrop (its ChessFloor), not a desk. Night squares, one board square each and lined up
    //      with the board, so the board looks set into an endless floor; thin charcoal lines; now and then a square lights up
    //      green and fades (the site's twinkle); a soft green light pools round the board, and far out it all fades to night.
    //      Flat and unlit like the site; the board's shadow falls on it from a shadow-only layer just above.
    const near = tl.side === "b" ? -1 : 1;
    const floorMat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, bg: { value: lin(BRAND.bg) }, line: { value: lin(BRAND.floorLine) }, check: { value: lin(BRAND.floorCheck) }, glow: { value: lin(BRAND.glow) }, centre: { value: new THREE.Vector2(0, 0.6 * near) } },
      vertexShader: `varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float time; uniform vec3 bg, line, check, glow; uniform vec2 centre; varying vec2 vW;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec2 c = floor(vW), f = fract(vW), d = min(f, 1. - f), fw = max(fwidth(vW), vec2(1e-4));
          float r = length(vW - centre);
          vec3 col = mix(bg, check, mod(c.x + c.y, 2.));
          float h = hash(c), h2 = hash(c + 17.3);
          float tw = step(.9, h) * pow(max(0., sin(time * (.5 + h2 * .9) + h2 * 40.)), 8.) * smoothstep(5.2, 6.5, r);
          col = mix(col, glow, tw * .13);
          float w = .018 + tw * .02, ln = 1. - smoothstep(w - fw.x, w + fw.x, d.x) * smoothstep(w - fw.y, w + fw.y, d.y);
          col = mix(col, mix(line, glow, tw * .45), ln * (1. - smoothstep(18., 34., r)));
          col += glow * .03 * (1. - smoothstep(4.5, 11., r));
          col = mix(col, bg, smoothstep(16., 40., r));
          gl_FragColor = vec4(col, 1.); }`,
    });
    this.floor = floorMat;
    // the plain look: nothing but dark, with a faint pool of teal on the near side of the board
    const plainMat = new THREE.ShaderMaterial({ uniforms: { bg: { value: lin(PLAIN.bg) }, pool: { value: lin(PLAIN.pool) }, near: { value: near } }, vertexShader: floorMat.vertexShader,
      fragmentShader: `uniform vec3 bg, pool; uniform float near; varying vec2 vW; void main(){ float r = length((vW - vec2(0., 5.5 * near)) * vec2(.85, 1.)); gl_FragColor = vec4(mix(pool, bg, smoothstep(1., 10., r)), 1.); }` });
    const table = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), plain ? plainMat : floorMat);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.ShadowMaterial({ opacity: 0.5 }));
    shade.rotation.x = -Math.PI / 2; shade.position.y = -H + 0.002; shade.receiveShadow = true;
    this.scene.add(shade);
    table.rotation.x = -Math.PI / 2; table.position.y = -H;
    this.scene.add(table);

    // ---- board: a frame with its coordinates and the brand's site printed on it, an inlay line, the brand's squares
    const R = 0.16, shape = new THREE.Shape(), E = TOP;
    shape.moveTo(-E + R, -E); shape.lineTo(E - R, -E); shape.quadraticCurveTo(E, -E, E, -E + R); shape.lineTo(E, E - R); shape.quadraticCurveTo(E, E, E - R, E);
    shape.lineTo(-E + R, E); shape.quadraticCurveTo(-E, E, -E, E - R); shape.lineTo(-E, -E + R); shape.quadraticCurveTo(-E, -E, -E + R, -E);
    const print = this.framePrint(logo.image as HTMLImageElement, labelFont);
    print.anisotropy = aniso; print.repeat.set(1 / (2 * PRINT), 1 / (2 * PRINT)); print.offset.set(0.5, 0.5);
    const slate = { color: lin(plain ? PLAIN.frame : BRAND.frame), roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.5, specularIntensity: 0.5 };
    const top = new THREE.Mesh(new THREE.ShapeGeometry(shape, 12), new THREE.MeshPhysicalMaterial({ ...slate, color: lin("#ffffff"), map: print }));
    top.rotation.x = -Math.PI / 2; top.position.y = -0.0015; top.receiveShadow = true;
    // the rim: a rounded crest, a 45-degree edge that catches the room's light, straight sides, a small foot that tucks in
    const r = 0.08, run = EDGE - TOP, crest: [number, number, number][] = [];
    for (let k = 0; k <= 4; k++) { const a = Math.PI / 2 - (k / 4) * (Math.PI / 4); crest.push([r * Math.cos(a), -r + r * Math.sin(a), a]); }
    const [cx, cy] = crest[4], down = run - cx; // the angled face, after the crest
    // how light the slate is along the profile: a polished line on the crest, a lighter angled face, darker sides
    const shine = [1, 2.6, 3, 2.4, 1.9];
    const rimGeo = this.sweep(shape, 48, [
      [...crest.map(([o, y, a], k) => [o, y, Math.cos(a), Math.sin(a), shine[k]] as [number, number, number, number, number]), [run, cy - down, Math.SQRT1_2, Math.SQRT1_2, 1.5]],
      [[run, cy - down, 1, 0, 1.25], [run, -H + 0.05, 1, 0, 0.8]],
      [[run, -H + 0.05, 0.78, -0.62, 0.6], [run - 0.04, -H, 0.78, -0.62, 0.5]],
    ]);
    const edge = new THREE.Mesh(rimGeo, new THREE.MeshPhysicalMaterial({ ...slate, vertexColors: true, roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 1 }));
    edge.position.y = -0.0015; edge.castShadow = edge.receiveShadow = true;
    this.scene.add(top, edge);
    const inlay = new THREE.Mesh(new THREE.PlaneGeometry(8.1, 8.1), new THREE.MeshPhysicalMaterial({ color: lin(BRAND.glow), emissive: lin(BRAND.glow), emissiveIntensity: 0.18, roughness: 0.35, clearcoat: 0.6, envMapIntensity: 0.6 }));
    inlay.rotation.x = -Math.PI / 2; inlay.position.y = -0.0008; inlay.receiveShadow = true;
    if (!plain) this.scene.add(inlay); else this.squarePrint(labelFont);
    const grain = this.paperGrain(); grain.anisotropy = aniso;
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
      const light = (f + r) % 2 === 1;
      const base = lin(plain ? (light ? PLAIN.light : PLAIN.dark) : light ? BRAND.lightSquare : BRAND.darkSquare);
      const mat = new THREE.MeshPhysicalMaterial({ color: base.clone(), map: grain, roughness: 0.72, clearcoat: 0.22, clearcoatRoughness: 0.4, specularIntensity: 0.35, envMapIntensity: 0.6, emissive: lin("#000000") });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      m.rotation.x = -Math.PI / 2; m.position.set(f - 3.5, 0, 3.5 - r); m.receiveShadow = true;
      this.scene.add(m);
      this.squares.set(String.fromCharCode(97 + f) + (r + 1), { mat, base });
    }

    // ---- pieces
    const proto: Record<string, THREE.Object3D> = {};
    set.scene.traverse((o) => { const m = o.name.match(/^piece_(\w+?)_(white|black)(?:_01)?$/); if (m) proto[m[2][0] + m[1]] = o; });
    for (const p of tl.pieces) {
      const src = proto[p.color + NODE[p.type]];
      if (!src) throw new Error(`no model for ${p.color}${p.type}`);
      const g = new THREE.Group(), inner = src.clone(true);
      inner.position.set(0, 0, 0); inner.scale.setScalar(SCALE); inner.rotation.y = Math.PI + (p.type === "n" ? (p.color === "w" ? 1 : -1) * 0.95 : 0); // knights turn to show their profile
      const mats: THREE.MeshPhysicalMaterial[] = [], outlines: [THREE.Mesh, THREE.Material][] = [];
      inner.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const s = mesh.material as THREE.MeshStandardMaterial;
        const white = p.color === "w";
        const m = new THREE.MeshPhysicalMaterial({ aoMap: s.aoMap, color: lin(white ? "#f0f5f8" : "#1a1e23"), roughness: white ? 0.6 : 0.5, clearcoat: white ? 0.25 : 0.5, clearcoatRoughness: 0.3, envMapIntensity: white ? 0.8 : 1, emissive: lin("#000000") });
        m.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", `{ float f = pow(1. - saturate(dot(normal, normalize(vViewPosition))), ${white ? "1.9" : "2.6"}); outgoingLight = mix(outgoingLight, vec3(${white ? ".045,.06,.075" : ".30,.36,.40"}), f * ${white ? ".9" : ".5"}); }
#include <opaque_fragment>`);
        };
        m.customProgramCacheKey = () => (white ? "edge-w" : "edge-b");
        mesh.material = m; mesh.castShadow = mesh.receiveShadow = true;
        mats.push(m);
        // the site draws its pieces with an outline; so do we: dark around white, light around black
        const line = new THREE.MeshBasicMaterial({ color: lin(white ? "#2a343d" : "#6a7783"), side: THREE.BackSide, toneMapped: false });
        line.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${((white ? 0.0145 : 0.011) / SCALE).toFixed(7)};`); };
        line.customProgramCacheKey = () => (white ? "line-w" : "line-b");
        outlines.push([mesh, line]);
      });
      for (const [mesh, line] of outlines) mesh.add(new THREE.Mesh(mesh.geometry, line));
      g.add(inner); this.scene.add(g);
      this.pieces.set(p.id, { group: g, mats, base: mats.map((m) => m.color.clone()) });
    }

    // ---- paths, arrows, landing rings
    for (const m of tl.moves) {
      const end = [...tl.moves.filter((q) => q.t0 > m.t0 + 1e-3).map((q) => q.t0), ...tl.rewinds.filter((q) => q.t0 > m.t0).map((q) => q.t0)].sort((a, b) => a - b)[0] ?? Infinity;
      // the arrow comes first, then the piece follows it
      const s0 = m.t0 - m.lead;
      // the viewer's own moves are green, the other side's amber, whichever colour the viewer plays
      const tone: Tone = m.color === (tl.side ?? "w") ? "white" : "black";
      if (!plain) this.addRibbon(m.from, m.to, tone, m.type === "n", true, 0.1, (t) => ({ p: smooth((t - s0) / Math.max(m.lead, 0.22)), a: t < s0 ? 0 : 1 - ramp(t, m.t1 - 0.06, m.t1 + 0.2) }));
      this.addRing(m.to, m.t1 - 0.03, tone, !!m.captured);
      if (m.check) for (const c of m.checkers ?? []) this.addRibbon(c, m.king!, "danger", this.pieceTypeAt(tl, c, m.t1) === "n", true, 0.095, (t) => ({ p: smooth((t - m.t1 - 0.05) / 0.35), a: t < m.t1 ? 0 : m.mate ? 1 - ramp(t, this.anim.toppleAt - 0.4, this.anim.toppleAt) : 1 - ramp(t, end - 0.1, end + 0.2) }));
    }
    for (const a of tl.arrows) this.addRibbon(a.from, a.to, a.tone, this.isKnightHop(a.from, a.to), true, 0.1, (t) => ({ p: smooth((t - a.t0) / 0.45), a: t < a.t0 ? 0 : 1 - ramp(t, a.t1 - 0.25, a.t1) }));

    if (this.anim.mate && !plain) {
      const n = 210, geo = new THREE.PlaneGeometry(0.15, 0.24);
      this.confetti = new THREE.InstancedMesh(geo, new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, roughness: 0.5, emissiveIntensity: 0.2 }), n);
      const cols = BRAND.confetti.map(lin);
      for (let i = 0; i < n; i++) this.confetti.setColorAt(i, cols[i % cols.length]);
      this.confetti.frustumCulled = false; this.confetti.castShadow = false;
      this.scene.add(this.confetti);
    }
  }

  /** what's printed on the frame's top: coordinates on the near and left sides, the brand's site up the right side, as seen from the side being played */
  private framePrint(logo: HTMLImageElement, font: string) {
    const N = 4096, k = N / (2 * PRINT), c = document.createElement("canvas"); c.width = c.height = N;
    const g = c.getContext("2d")!, mid = ((BORDER[0] + BORDER[1]) / 2) * k, black = this.anim.tl.side === "b";
    g.fillStyle = this.anim.tl.look === "plain" ? PLAIN.frame : BRAND.frame; g.fillRect(0, 0, N, N);
    g.translate(N / 2, N / 2);
    if (black) g.rotate(Math.PI); // printed for the player sitting at the other end
    if (this.anim.plain) { // the plain look: the web address, big, in the middle of the edge nearest the viewer (its coordinates are on the squares)
      const parts = [...(brand.name as [string, string][]), [brand.domain, brand.name[0][1]] as [string, string]], size = Math.round(0.37 * k), L = 0.38 * k, gap = 0.1 * k;
      g.font = `900 ${size}px ${font}`; g.letterSpacing = `${-0.02 * size}px`; g.textAlign = "left"; g.textBaseline = "alphabetic";
      const widths = parts.map(([s]) => g.measureText(s).width);
      let x = -(L + gap + widths.reduce((a, b) => a + b, 0)) / 2;
      g.drawImage(logo, x, mid - L / 2, L, L); x += L + gap;
      parts.forEach(([s, col], i) => { g.fillStyle = col; g.fillText(s, x, mid + size * 0.36); x += widths[i]; });
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
      return map;
    }
    const at = (x: number) => x * k;
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = BRAND.framePrint;
    g.font = `700 ${Math.round(0.27 * k)}px ${font}`;
    const files = black ? "HGFEDCBA" : "ABCDEFGH", ranks = black ? "87654321" : "12345678";
    for (let i = 0; i < 8; i++) {
      g.fillText(files[i], at(i - 3.5), mid + 0.02 * k);
      g.fillText(ranks[i], -mid, at(3.5 - i) + 0.02 * k);
    }
    // the brand, reading up the right-hand side
    g.save(); g.translate(mid, at(1.6)); g.rotate(-Math.PI / 2);
    const size = Math.round(0.29 * k), L = 0.36 * k, gap = 0.1 * k;
    g.font = `800 ${size}px ${font}`; g.letterSpacing = `${-0.02 * size}px`; g.textAlign = "left"; g.textBaseline = "alphabetic";
    const parts = [...(brand.name as [string, string][]), ...(brand.domain ? [[brand.domain, brand.name[0][1]] as [string, string]] : [])];
    const widths = parts.map(([t]) => g.measureText(t).width);
    let x = 0;
    g.save(); g.beginPath(); g.roundRect(x, -L / 2, L, L, L * brand.logoCorner); g.clip(); g.drawImage(logo, x, -L / 2, L, L); g.restore();
    x += L + gap;
    parts.forEach(([t, col], i) => { g.fillStyle = col; g.fillText(t, x, size * 0.36); x += widths[i]; });
    g.restore();
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }

  /** the plain look's coordinates: small, in the corners of the near rank's and the left file's squares */
  private squarePrint(font: string) {
    const N = 2048, k = N / 8, black = this.anim.tl.side === "b", c = document.createElement("canvas"); c.width = c.height = N;
    const g = c.getContext("2d")!;
    if (black) { g.translate(N, N); g.rotate(Math.PI); }
    g.font = `800 ${Math.round(0.21 * k)}px ${font}`; g.textBaseline = "alphabetic";
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? PLAIN.dark : PLAIN.light; g.textAlign = "right"; g.fillText((black ? "hgfedcba" : "abcdefgh")[i], (i + 0.95) * k, 7.94 * k);
      g.fillStyle = i % 2 ? PLAIN.light : PLAIN.dark; g.textAlign = "left"; g.fillText((black ? "12345678" : "87654321")[i], 0.05 * k, (i + 0.21) * k);
    }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = this.r.capabilities.getMaxAnisotropy();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.8, envMapIntensity: 0.6 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.004; m.receiveShadow = true;
    this.scene.add(m);
  }

  /** A ring swept around a shape's outline: each strip is a run of [out, y, normal out, normal up] profile points, smooth
   *  inside a strip, with a hard edge between strips; the fifth number is a brightness for the vertex colour. */
  private sweep(shape: THREE.Shape, n: number, strips: [number, number, number, number, number][][]) {
    const pts = shape.getSpacedPoints(n * 4).slice(0, -1), m = pts.length;
    const outN = pts.map((p, i) => { const a = pts[(i + m - 1) % m], b = pts[(i + 1) % m]; const t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize(); return new THREE.Vector2(t.y, -t.x); });
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    for (const strip of strips) {
      const base = pos.length / 3;
      for (let i = 0; i <= m; i++) {
        const p = pts[i % m], q = outN[i % m];
        for (const [o, y, no, nu, c] of strip) { pos.push(p.x + q.x * o, y, -(p.y + q.y * o)); nor.push(q.x * no, nu, -q.y * no); col.push(c, c, c); }
      }
      const w = strip.length;
      for (let i = 0; i < m; i++) for (let j = 0; j < w - 1; j++) {
        const a = base + i * w + j, b = a + w;
        idx.push(a, a + 1, b, b, a + 1, b + 1); // counter-clockwise seen from outside
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    return g;
  }

  /** a faint print texture for the squares, so they read as a real surface up close */
  private paperGrain() {
    const N = 512, c = document.createElement("canvas"); c.width = c.height = N;
    const g = c.getContext("2d")!, img = g.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const v = 247 + 8 * rnd(i * 0.731) - 3 * rnd(Math.floor(i / N) * 0.37 + (i % N) * 0.0021); img.data.set([v, v, v, 255], i * 4); }
    g.putImageData(img, 0, 0);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.NoColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
    return map;
  }

  private isKnightHop(a: string, b: string) { const [p, q] = [sq(a), sq(b)], d = [Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])].sort(); return d[0] === 1 && d[1] === 2; }

  private pieceTypeAt(tl: Timeline, square: string, t: number) {
    const [x, z] = world(square);
    return tl.pieces.find((p) => { const q = this.anim.pose(p.id, t + 0.02); return q.s > 0.5 && Math.hypot(q.x - x, q.z - z) < 0.2; })?.type;
  }

  /** A flat line on the board that draws itself from one square to another (an L for knights), with an optional arrowhead. */
  private addRibbon(from: string, to: string, tone: Tone, knight: boolean, head: boolean, width: number, show: (t: number) => { p: number; a: number }) {
    const [ax, az] = world(from), [bx, bz] = world(to);
    const pts: [number, number][] = [[ax, az]];
    if (knight) pts.push(Math.abs(bx - ax) > Math.abs(bz - az) ? [bx, az] : [ax, bz]);
    pts.push([bx, bz]);
    let total = 0;
    const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    total = lens.reduce((a, b) => a + b, 0);
    const stop = head ? total - 0.14 : total; // arrows stop short of the piece they point at
    const verts: number[] = [], uvs: number[] = [], idx: number[] = [];
    let run = 0;
    const strip = (p: [number, number], q: [number, number], s0: number, s1: number) => {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L, b = verts.length / 3, W = width * 2.4;
      for (const [c, s] of [[p, s0], [q, s1]] as const) for (const e of [-1, 1]) { verts.push(c[0] + nx * W * e, 0, c[1] + nz * W * e); uvs.push(s, e * 2.4); }
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    };
    for (let i = 0; i < lens.length; i++) {
      // both legs of an L overlap by half a line width so the corner is filled
      const [p, q] = [pts[i], pts[i + 1]], ux = (q[0] - p[0]) / lens[i], uz = (q[1] - p[1]) / lens[i];
      const e0 = i > 0 ? width : 0, e1 = i < lens.length - 1 ? width : 0;
      strip([p[0] - ux * e0, p[1] - uz * e0], [q[0] + ux * e1, q[1] + uz * e1], run - e0, run + lens[i] + e1);
      run += lens[i];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(idx);
    const make = (ghost: boolean) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: !ghost, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { col: { value: lin(TONES[tone]).multiplyScalar(ghost ? 0.9 : 1.05) }, p: { value: 0 }, a: { value: 0 }, total: { value: total }, stop: { value: stop }, width: { value: width }, head: { value: head ? 1 : 0 }, ghost: { value: ghost ? 0.3 : 1 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec2 vUv; uniform vec3 col; uniform float p,a,total,stop,width,head,ghost;
        void main(){ float s = vUv.x, e = abs(vUv.y)*width; float tip = p*stop; float hl = head*width*3.4; float o = width*.34;
          float neck = tip - hl*.96;
          float body = (1.-smoothstep(width*.86, width, e)) * step(s, neck) * smoothstep(.0,.05,s);
          float bodyO = (1.-smoothstep(width*.86+o, width+o, e)) * step(s, neck+.01) * smoothstep(-.02,.0,s);
          float hw = width*2.35*clamp((tip - s)/max(hl,1e-4),0.,1.);
          float hd = head * step(tip-hl, s) * step(s, tip) * (1.-smoothstep(hw*.9, hw, e)) * smoothstep(0.,.3,p*total);
          float hwO = (width*2.35+o*1.5)*clamp((tip + o*1.6 - s)/max(hl+o*2.6,1e-4),0.,1.);
          float hdO = head * step(tip-hl-o, s) * step(s, tip+o*1.6) * (1.-smoothstep(hwO*.92, hwO, e)) * smoothstep(0.,.3,p*total);
          float root = ghost < .5 ? smoothstep(.42,.8,s) : 1.; // seen through pieces in its way, not through the one that moves
          float k = max(body, hd)*root, ko = max(bodyO, hdO)*.82*root;
          float al = max(k, ko); if (al*a < .003) discard; gl_FragColor = vec4(mix(vec3(.004,.012,.012), col, k), al*a*ghost); }`,
    });
    const mat = make(false), gmat = make(true);
    const mesh = new THREE.Mesh(geo, mat), ghost = new THREE.Mesh(geo, gmat);
    mesh.position.y = ghost.position.y = head ? 0.016 : 0.01; mesh.renderOrder = 2; ghost.renderOrder = 9;
    ghost.visible = head;
    this.scene.add(mesh, ghost);
    this.ribbons.push({ mesh, ghost, mat, gmat, show });
  }

  private addRing(at: string, t: number, tone: Tone, strong: boolean) {
    const [x, z] = world(at);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      uniforms: { k: { value: 0 }, col: { value: lin(TONES[tone]).lerp(lin("#fff4dd"), 0.55) }, gain: { value: strong ? 0.9 : 0.5 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec2 vUv; uniform float k, gain; uniform vec3 col; void main(){ float d = length(vUv); float r = mix(.3,.95, 1.-pow(1.-k,3.)); float w = mix(.2,.04,k);
        float a = exp(-pow((d-r)/w,2.))*pow(1.-k,1.4)*gain; if(a<.003) discard; gl_FragColor = vec4(col*a, a); }` });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(strong ? 3 : 2.3, strong ? 3 : 2.3), mat);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.02, z); mesh.renderOrder = 3;
    this.scene.add(mesh);
    this.rings.push({ mesh, mat, t, strong });
  }

  private pose(t: number) {
    for (const [id, p] of this.pieces) {
      const q = this.anim.pose(id, t);
      p.group.visible = q.s > 0.01;
      p.group.position.set(q.x, q.y, q.z); p.group.rotation.set(q.rx, q.ry, q.rz); p.group.scale.setScalar(Math.max(q.s, 0.001));
    }
    if (this.confetti && this.anim.mate) this.poseConfetti(t - this.anim.mateFx);
    const c = this.anim.camera(t);
    return c;
  }

  private poseConfetti(u: number) {
    const on = u > 0 && u < 4.2;
    this.confetti!.visible = on;
    if (!on) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), k = this.mateKing();
    for (let i = 0; i < this.confetti!.count; i++) {
      const a = rnd(i) * Math.PI * 2, r = 1.2 + rnd(i + 500) * 3.6, vy = 5.4 + rnd(i + 900) * 4.6, d = 1.25 + rnd(i + 300) * 0.5;
      const drag = (1 - Math.exp(-d * u)) / d, fall = 2.3 + rnd(i + 77) * 1.3;
      // a burst that slows down, then flutters to the board
      const y = 0.8 + (vy + fall) * drag * 1.15 - fall * u * 0.98;
      const x = k[0] + Math.cos(a) * r * drag * 1.7 + Math.sin(u * 2.2 + i) * 0.12, z = k[1] + Math.sin(a) * r * drag * 1.5 + Math.cos(u * 1.9 + i * 2) * 0.12;
      const landed = y < 0.03;
      e.set(landed ? -Math.PI / 2 : u * (3 + rnd(i + 11) * 6) + i, landed ? 0 : u * (2 + rnd(i + 21) * 4), landed ? i : u * 2 + i);
      const s = clamp(u * 8) * (1 - ramp(u, 3.3, 4.2));
      m.compose(new THREE.Vector3(x, Math.max(y, 0.03 + (i % 9) * 0.002), z), q.setFromEuler(e), new THREE.Vector3(s, s, s));
      this.confetti!.setMatrixAt(i, m);
    }
    this.confetti!.instanceMatrix.needsUpdate = true;
  }

  private mateKing() { return world(sq(this.anim.mate!.king!)); }

  private colours(t: number) {
    const tmp = new THREE.Color();
    for (const [id, p] of this.pieces) {
      const { tone, k } = this.anim.pieceTint(id, t);
      tmp.set(TONES[tone]);
      p.mats.forEach((m, i) => { m.color.copy(p.base[i]).lerp(tmp, k * 0.82); m.emissive.copy(tmp).multiplyScalar(k * (tone === "danger" ? 0.1 : 0.14)); });
    }
    const sqs = this.anim.squareTint(t);
    for (const [name, s] of this.squares) {
      const v = sqs.get(name);
      s.mat.color.copy(s.base);
      s.mat.emissive.setRGB(0, 0, 0);
      if (v) { tmp.set(TONES[v.tone]); s.mat.color.lerp(tmp, v.k * 0.9); s.mat.emissive.copy(tmp).multiplyScalar(v.k * (v.tone === "last" || v.tone === "trail" ? 0.06 : 0.2)); }
    }
    for (const r of this.ribbons) { const { p, a } = r.show(t); r.mesh.visible = a > 0.004; r.ghost.visible = r.mesh.visible && r.mat.uniforms.head.value > 0; for (const m of [r.mat, r.gmat]) { m.uniforms.p.value = p; m.uniforms.a.value = a; } }
    for (const r of this.rings) { const k = (t - r.t) / (r.strong ? 0.6 : 0.5); r.mesh.visible = k > 0 && k < 1; r.mat.uniforms.k.value = clamp(k); }
  }

  render(t: number, samples: number, shutter: number) {
    const { r, cam, w, h } = this;
    this.colours(t);
    if (this.floor) this.floor.uniforms.time.value = t;
    const [A, B] = this.acc;
    let read = A, write = B;
    r.setRenderTarget(read); r.setClearColor(0x000000, 1); r.clear();
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(), right = new THREE.Vector3(), vup = new THREE.Vector3();
    const gold = Math.PI * (3 - Math.sqrt(5)), LENS = 0.03;
    for (let i = 0; i < samples; i++) {
      const n = i + 1;
      const ts = t + shutter * ((((i * 19) % samples) + 0.5) / samples - 0.5); // a shuffled, even spread over the shutter
      const c = this.pose(ts);
      const target = new THREE.Vector3(...c.target), pos = new THREE.Vector3(...c.pos);
      fwd.subVectors(target, pos).normalize(); right.crossVectors(fwd, up).normalize(); vup.crossVectors(right, fwd);
      const lr = LENS * Math.sqrt((i + 0.5) / samples), la = i * gold;
      pos.addScaledVector(right, lr * Math.cos(la)).addScaledVector(vup, lr * Math.sin(la));
      cam.position.copy(pos); cam.up.copy(up); cam.lookAt(target);
      cam.setViewOffset(w, h, halton(n, 2) - 0.5, halton(n, 3) - 0.5 + h * SCREEN_LIFT, w, h);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();

      // key light: a soft window, high on the left; dome: one random patch of sky per sample (this is the ambient occlusion)
      const ka = halton(n, 5) * Math.PI * 2, kr = Math.sqrt(halton(n, 7)) * 2.1;
      this.key.position.set(-11 + Math.cos(ka) * kr, 17 + Math.sin(ka) * kr * 0.6, 3.5 + Math.sin(ka) * kr);
      const da = halton(n, 11) * Math.PI * 2, dr = Math.sqrt(halton(n, 13) * 0.94);
      this.dome.position.set(Math.cos(da) * dr * 30, Math.sqrt(1 - dr * dr) * 30, Math.sin(da) * dr * 30);

      r.setRenderTarget(this.sampleRT);
      r.render(this.scene, cam);
      const u = (this.addQuad.material as THREE.ShaderMaterial).uniforms;
      u.a.value = read.texture; u.b.value = this.sampleRT.texture; u.k.value = 1 / samples;
      r.setRenderTarget(write); this.addQuad.render(r);
      [read, write] = [write, read];
    }
    const bu = (this.brightQuad.material as THREE.ShaderMaterial).uniforms; bu.a.value = read.texture;
    r.setRenderTarget(this.bloom[0]); this.brightQuad.render(r);
    const lu = (this.blurQuad.material as THREE.ShaderMaterial).uniforms;
    for (let k = 0; k < 2; k++) {
      lu.a.value = this.bloom[0].texture; lu.dir.value.set((1 + k) / this.bloom[0].width, 0); r.setRenderTarget(this.bloom[1]); this.blurQuad.render(r);
      lu.a.value = this.bloom[1].texture; lu.dir.value.set(0, (1 + k) / this.bloom[0].height); r.setRenderTarget(this.bloom[0]); this.blurQuad.render(r);
    }
    const ou = (this.outQuad.material as THREE.ShaderMaterial).uniforms; ou.a.value = read.texture; ou.b.value = this.bloom[0].texture; ou.grey.value = this.anim.grey(t);
    r.setRenderTarget(null); this.outQuad.render(r);
    r.getContext().finish();
  }

  dispose() { this.r.dispose(); }
}
