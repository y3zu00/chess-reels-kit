// The battle's 3D world: a night park with a giant outdoor chess set (rain, lamps, trees, a city behind), and the domain
// (the same game on colossal pieces, a board floating in a void under a black sun). Every frame is an average of a few
// jittered samples (motion blur, soft edges, a little depth of field), then bloom, a colour grade and the anime hits
// (flash, impact frames, chromatic split) in one last pass.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import brand from "../../brand.json";
import { clamp, ramp, smooth } from "../anim";
import { Director, fileRank, TABLE } from "./direct";
import { FighterRig } from "./Fighter";
import { Hall } from "./Hall";
import type { BattleTimeline } from "./types";

/** the fonts the 3D world prints with: captions-style type, a hand for the scoresheets, the brand's for the phone */
export type SceneFonts = { print: string; hand: string; brand: string };

const MODEL_SQUARE = 0.057888;
const NODE: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const C = (h: string) => new THREE.Color(h);
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

type PieceObj = { group: THREE.Group; inner: THREE.Object3D; mats: THREE.MeshPhysicalMaterial[]; ink: THREE.MeshBasicMaterial[]; color: "w" | "b"; light: THREE.PointLight };

export class BattleScene {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam: THREE.PerspectiveCamera;
  private d: Director;
  private park = new THREE.Group();
  private domain = new THREE.Group();
  private board = new THREE.Group();
  private squares = new Map<string, THREE.MeshStandardMaterial>();
  private marks = new Map<string, THREE.Mesh>();
  private pieces = new Map<string, PieceObj>();
  private fighters = new Map<string, FighterRig>();
  private auraLights = new Map<string, THREE.PointLight>();
  private uni = { time: { value: 0 }, center: { value: new THREE.Vector3() }, flashSky: { value: 0 } };
  private rain!: THREE.Mesh;
  private sparks!: THREE.InstancedMesh;
  private shards!: THREE.InstancedMesh;
  private rings: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; at: string; big: boolean }[] = [];
  private beams: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; from: string; to: string; t0: number; t1: number }[] = [];
  private auraFx: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; id: string }[] = [];
  private debris!: THREE.InstancedMesh;
  private hemi = new THREE.HemisphereLight("#41507e", "#0b0a10", 1.0);
  private moon = new THREE.DirectionalLight("#b9c8ff", 1.7);
  private fill = new THREE.DirectionalLight("#ffd7b0", 0.7);
  private rimL = new THREE.DirectionalLight("#ff9b47", 0);
  private envPark!: THREE.Texture;
  private parkFog = new THREE.FogExp2("#0c1222", 0.022);
  private sampleRT: THREE.WebGLRenderTarget;
  private acc: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private bloom: THREE.WebGLRenderTarget[];
  private addQuad: FullScreenQuad; private brightQuad: FullScreenQuad; private blurQuad: FullScreenQuad; private outQuad: FullScreenQuad;
  private hall?: Hall;
  private rimB = new THREE.DirectionalLight("#7fe0b4", 0);
  private hallFog = new THREE.FogExp2("#0a0d11", 0.085);

  static async load(canvas: HTMLCanvasElement, w: number, h: number, tl: BattleTimeline, url: (p: string) => string, fonts: SceneFonts) {
    const s = new BattleScene(canvas, w, h, tl);
    await s.build(url, fonts);
    return s;
  }

  private constructor(canvas: HTMLCanvasElement, private w: number, private h: number, tl: BattleTimeline) {
    this.d = new Director(tl);
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.r.setPixelRatio(1); this.r.setSize(w, h, false);
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.toneMapping = THREE.NoToneMapping;
    this.cam = new THREE.PerspectiveCamera(30, w / h, 0.05, 900);
    const ht = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.sampleRT = new THREE.WebGLRenderTarget(w, h, { ...ht, samples: 4 });
    const ft = { type: THREE.FloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.acc = [new THREE.WebGLRenderTarget(w, h, ft), new THREE.WebGLRenderTarget(w, h, ft)];
    this.bloom = [4, 4, 8, 8].map((d) => new THREE.WebGLRenderTarget(Math.round(w / d), Math.round(h / d), { ...ht, depthBuffer: false }));
    const vs = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
    const quad = (fs: string, uniforms: Record<string, THREE.IUniform>) =>
      new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: "varying vec2 vUv;\n" + fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false }));
    this.addQuad = quad("uniform sampler2D a, b; uniform float k; void main(){ vec3 s = min(texture2D(b, vUv).rgb, vec3(24.)); gl_FragColor = vec4(texture2D(a, vUv).rgb + s * k, 1.); }",
      { a: { value: null }, b: { value: null }, k: { value: 1 } });
    this.brightQuad = quad(`uniform sampler2D a; uniform vec2 px; void main(){
      vec3 c = vec3(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) c += texture2D(a, vUv + (vec2(x,y)-1.5)*px).rgb; c /= 16.;
      float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.62, 1.5, l), 1.); }`, { a: { value: null }, px: { value: new THREE.Vector2(1 / w, 1 / h) } });
    this.blurQuad = quad(`uniform sampler2D a; uniform vec2 dir; void main(){ vec3 c = vec3(0.); float s = 0.;
      for(int i=-12;i<=12;i++){ float f = exp(-float(i*i)/50.); c += texture2D(a, vUv + dir*float(i)).rgb*f; s += f; } gl_FragColor = vec4(c/s, 1.); }`, { a: { value: null }, dir: { value: new THREE.Vector2() } });
    this.outQuad = quad(`uniform sampler2D a, b, c; uniform float exposure, chroma, flash, impact, grade, sat, memory;
      vec3 neutral(vec3 color){
        const float startCompression = 0.8 - 0.04; const float desaturation = 0.15;
        float x = min(color.r, min(color.g, color.b)); float offset = x < 0.08 ? x - 6.25*x*x : 0.04; color -= offset;
        float peak = max(color.r, max(color.g, color.b)); if (peak < startCompression) return color;
        float d = 1. - startCompression; float newPeak = 1. - d*d/(peak + d - startCompression); color *= newPeak/peak;
        float g = 1. - 1./(desaturation*(peak - newPeak) + 1.); return mix(color, vec3(newPeak), g); }
      vec3 scene(vec2 uv){ return texture2D(a, uv).rgb + texture2D(b, uv).rgb * .55 + texture2D(c, uv).rgb * .35; }
      void main(){
        vec2 q = vUv - .5; vec2 o = q * chroma;
        vec3 col = vec3(scene(vUv + o).r, scene(vUv).g, scene(vUv - o).b) * exposure;
        float v = smoothstep(1.05, .3, length(q * vec2(1.0, .82))); col *= mix(.55, 1., v);
        col = neutral(col);
        col = mix(vec3(1.055)*pow(col, vec3(1./2.4)) - .055, col*12.92, vec3(lessThanEqual(col, vec3(.0031308))));
        float l = dot(col, vec3(.2126,.7152,.0722));
        col = mix(vec3(l), col, sat);
        // park: cool shadows, warm lights; domain: deep, green-black shadows, hotter highlights
        vec3 park = col * vec3(.97, 1., 1.06) + vec3(-.01, .0, .02) * (1. - l);
        vec3 dom = mix(col * vec3(.94, 1.04, 1.0), col * col * (3. - 2. * col), .35);
        col = mix(park, dom, grade);
        col = mix(col, col*col*(3.-2.*col), .18);
        // a memory: drained to a cold green-grey, the edges dark
        if (memory > 0.) {
          float lm = dot(col, vec3(.2126,.7152,.0722));
          vec3 mono = mix(vec3(lm), col, .3) * vec3(.88, 1.02, 1.) + vec3(0., .014, .01);
          col = mix(col, mono, memory);
          col *= mix(1., mix(.3, 1., smoothstep(1.2, .25, length(q * vec2(1., .78)))), memory);
        }
        if (impact > .5) { float m = step(.33, l); col = impact < 1.5 ? vec3(1. - m) : vec3(m) * vec3(1., .96, .9); }
        col = mix(col, vec3(1.), flash);
        float n = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); col += (n-.5)/255.;
        gl_FragColor = vec4(col, 1.); }`,
      { a: { value: null }, b: { value: null }, c: { value: null }, exposure: { value: 1 }, chroma: { value: 0 }, flash: { value: 0 }, impact: { value: 0 }, grade: { value: 0 }, sat: { value: 1.08 }, memory: { value: 0 } });
  }

  private async build(url: (p: string) => string, fonts: SceneFonts) {
    const gltf = new GLTFLoader(), tl = this.d.tl, font = fonts.print, hall = this.d.hall;
    const pm = new THREE.PMREMGenerator(this.r);
    this.envPark = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envPark;
    this.scene.environmentIntensity = 0.22;
    this.scene.background = C("#05070c");
    this.scene.add(this.park, this.domain, this.board);

    // ---- light
    this.scene.add(this.hemi);
    this.moon.position.set(-9, 15, -7); this.moon.castShadow = true; this.moon.shadow.mapSize.set(2048, 2048);
    Object.assign(this.moon.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
    this.moon.shadow.bias = -0.0005; this.moon.shadow.normalBias = 0.03; this.moon.shadow.radius = 3;
    this.fill.position.set(7, 9, 12); this.rimL.position.set(4, 10, -20);
    this.scene.add(this.moon, this.moon.target, this.fill, this.fill.target, this.rimL, this.rimL.target);

    const glowTex = this.glowTexture();
    if (hall) {
      this.scene.add(this.rimB, this.rimB.target);
      this.hall = await Hall.build(this.scene, this.d, url, fonts, this.bandTexture());
      // the table's own lamp, straight above it, is the light that matters: it casts the shadows
      const key = this.hall.key;
      key.position.set(0.05, 2.3, 0.12); key.target.position.set(0, TABLE.y, 0);
      key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.004; key.shadow.radius = 4;
      Object.assign(key.shadow.camera, { near: 0.6, far: 3.2 });
      this.moon.castShadow = false;
      this.rimB.position.set(-2.5, 3.2, 5); this.rimL.position.set(2.5, 3.2, -5);
      this.scene.add(key, key.target);
    } else { this.buildPark(font); this.buildDomain(); }
    this.buildBoard(font);

    // ---- pieces: a giant outdoor set (glossy plastic, an ink outline, a glow when they fly)
    const set = await gltf.loadAsync(url("models/chess_set/chess_set.gltf"));
    const proto: Record<string, THREE.Object3D> = {};
    set.scene.traverse((o) => { const m = o.name.match(/^piece_(\w+?)_(white|black)(?:_01)?$/); if (m) proto[m[2][0] + m[1]] = o; });
    for (const p of tl.pieces) {
      const src = proto[p.color + NODE[p.type]];
      if (!src) throw new Error(`no model for ${p.color}${p.type}`);
      const group = new THREE.Group(), inner = src.clone(true), white = p.color === "w";
      inner.position.set(0, 0, 0); inner.scale.setScalar(1 / MODEL_SQUARE);
      inner.rotation.y = (white ? Math.PI : 0) + (p.type === "n" ? (white ? 1 : -1) * 0.7 : 0);
      const mats: THREE.MeshPhysicalMaterial[] = [], ink: THREE.MeshBasicMaterial[] = [], add: [THREE.Mesh, THREE.Material][] = [];
      inner.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = new THREE.MeshPhysicalMaterial({ color: C(white ? "#f1efe8" : "#1b1e24"), roughness: white ? 0.38 : 0.3, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 1.2, emissive: C("#000000") });
        mesh.material = m; mesh.castShadow = mesh.receiveShadow = true; mats.push(m);
        const line = new THREE.MeshBasicMaterial({ color: C(white ? "#141820" : "#8a97a6"), side: THREE.BackSide });
        line.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${(0.0016).toFixed(5)};`); };
        line.customProgramCacheKey = () => `pink-${white}`;
        ink.push(line); add.push([mesh, line]);
      });
      for (const [mesh, line] of add) mesh.add(new THREE.Mesh(mesh.geometry, line));
      // a flying piece lights the board around it (not in the hall: a piece in a hand doesn't glow)
      const light = new THREE.PointLight(this.d.fighterOf(p.color).color, 0, 0, 2);
      light.position.set(0, 0.6, 0); if (!hall) group.add(light);
      group.add(inner); this.scene.add(group);
      this.pieces.set(p.id, { group, inner, mats, ink, color: p.color, light });
    }

    // ---- fighters
    for (const f of tl.fighters) {
      const rig = await FighterRig.load(gltf, url(`opponents/${f.model}.glb`), f, glowTex);
      this.scene.add(rig.root); this.fighters.set(f.id, rig);
      const l = new THREE.PointLight(f.color, 0, 7, 2); if (!hall) this.scene.add(l); this.auraLights.set(f.id, l);
      if (!hall) this.auraFx.push(this.auraParticles(f.id, f.color));
    }

    // ---- effects
    this.buildFx();
  }

  /** the toon light bands (the hall's background players are shaded like the fighters) */
  private bandTexture() {
    const t = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
    return t;
  }

  private glowTexture() {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.25, "rgba(255,255,255,0.7)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // ------------------------------------------------------------------ the park
  private buildPark(font: string) {
    const P = this.park;
    // wet stone pavers
    const N = 1024, cv = document.createElement("canvas"); cv.width = cv.height = N;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#0d0f12"; g.fillRect(0, 0, N, N);
    const n = 4, s = N / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 52 + rnd(i * 7 + j * 13) * 26, tint = rnd(i * 3 + j * 29) * 8;
      g.fillStyle = `rgb(${v + tint},${v + 2},${v + 8})`; g.fillRect(i * s + 5, j * s + 5, s - 10, s - 10);
      for (let k = 0; k < 900; k++) { const a = rnd(i * 1000 + j * 97 + k) * 30 - 15; g.fillStyle = `rgba(${a > 0 ? 255 : 0},${a > 0 ? 255 : 0},${a > 0 ? 255 : 0},${Math.abs(a) / 400})`; g.fillRect(i * s + 5 + rnd(k * 3.1 + i) * (s - 10), j * s + 5 + rnd(k * 7.7 + j) * (s - 10), 3, 3); }
    }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(60, 60); map.anisotropy = 8;
    const wet = document.createElement("canvas"); wet.width = wet.height = 256;
    const wg = wet.getContext("2d")!, img = wg.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const f = (a: number, b: number) => Math.sin(a * 0.05 + Math.sin(b * 0.031) * 2) * Math.cos(b * 0.043 + Math.sin(a * 0.027) * 2);
      const w = f(x, y) * 0.6 + f(x * 2.3 + 40, y * 2.1) * 0.4, v = w > 0.15 ? 92 : 170 + rnd(x * 256 + y) * 30; // puddles: glossy, but not mirrors (a mirror shows the stage light as a hot spot)
      img.data.set([v, v, v, 255], (y * 256 + x) * 4);
    }
    wg.putImageData(img, 0, 0);
    const rough = new THREE.CanvasTexture(wet); rough.wrapS = rough.wrapT = THREE.RepeatWrapping; rough.repeat.set(6, 6);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, metalness: 0, envMapIntensity: 0.6 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.004; ground.receiveShadow = true;
    P.add(ground);

    // lamps
    const pole = new THREE.MeshStandardMaterial({ color: "#16181c", roughness: 0.5, metalness: 0.6 });
    const bulb = new THREE.MeshBasicMaterial({ color: C("#ffd9a0").multiplyScalar(3.5), toneMapped: false });
    for (const [x, z] of [[-9.5, -4.2], [9.8, 4.4], [-8.4, 8.8], [8.8, -8.6], [-12, -10], [13, 10]]) { // far enough out that no board shot looks into a bulb
      const lamp = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.9, 10), pole); post.position.y = 1.95; post.castShadow = true;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.12, 0.34, 8), pole); head.position.y = 4.05;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 10), bulb); b.position.y = 3.84;
      const l = new THREE.PointLight("#ffb46a", 26, 0, 2); l.position.y = 3.7;
      lamp.add(post, head, b, l); lamp.position.set(x, 0, z); P.add(lamp);
    }
    // a big light over the board: the stage
    const spot = new THREE.SpotLight("#fff1dc", 150, 0, 0.5, 0.8, 2);
    spot.position.set(0.6, 9.5, 1.2); spot.target.position.set(0, 0, 0);
    spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02; spot.shadow.radius = 4;
    P.add(spot, spot.target);
    // trees
    const bark = new THREE.MeshStandardMaterial({ color: "#221a14", roughness: 0.9 });
    const leaf = new THREE.MeshStandardMaterial({ color: "#1b3a2e", roughness: 0.85, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rnd(i) * 0.4, rr = 11 + rnd(i + 9) * 9, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (Math.abs(x) < 4 && Math.abs(z) < 9) continue;
      const tree = new THREE.Group(), hgt = 2.6 + rnd(i + 3) * 1.6;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, hgt, 7), bark); trunk.position.y = hgt / 2; trunk.castShadow = true; tree.add(trunk);
      for (let k = 0; k < 3; k++) {
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 + rnd(i * 5 + k) * 0.8, 0), leaf);
        blob.position.set((rnd(i * 11 + k) - 0.5) * 1.4, hgt + 0.4 + k * 0.55, (rnd(i * 13 + k) - 0.5) * 1.4); blob.rotation.set(rnd(k + i), rnd(k * 2 + i), 0); blob.castShadow = true; tree.add(blob);
      }
      tree.position.set(x, 0, z); P.add(tree);
    }
    // the park's stone chess tables
    const stone = new THREE.MeshStandardMaterial({ color: "#4a4d52", roughness: 0.8 });
    const tcv = document.createElement("canvas"); tcv.width = tcv.height = 256;
    const tg = tcv.getContext("2d")!; tg.fillStyle = "#3d4046"; tg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { tg.fillStyle = (i + j) % 2 ? "#5b6b52" : "#c9cbb8"; tg.fillRect(24 + i * 26, 24 + j * 26, 26, 26); }
    const tmap = new THREE.CanvasTexture(tcv); tmap.colorSpace = THREE.SRGBColorSpace;
    for (const [x, z, ry] of [[-8.2, 1.6, 0.3], [8.6, -1.4, -0.2], [-8.8, -5.5, 0.8]]) {
      const tbl = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.72, 12), stone); ped.position.y = 0.36;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.86), [stone, stone, new THREE.MeshStandardMaterial({ map: tmap, roughness: 0.5 }), stone, stone, stone]); top.position.y = 0.75;
      tbl.add(ped, top);
      for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.45, 12), stone); st.position.set(sx * 0.75, 0.225, 0); tbl.add(st); }
      tbl.traverse((o) => { (o as THREE.Mesh).castShadow = (o as THREE.Mesh).receiveShadow = true; });
      tbl.position.set(x, 0, z); tbl.rotation.y = ry; P.add(tbl);
    }
    // the city behind the trees: towers with lit windows
    const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
      fog: false,
      vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vW; varying vec3 vN;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){ vec2 cell = vec2(floor((vW.x + vW.z) / 1.5), floor(vW.y / 2.2)); vec2 f = fract(vec2((vW.x + vW.z) / 1.5, vW.y / 2.2));
          float win = step(.25, f.x) * step(f.x, .75) * step(.3, f.y) * step(f.y, .78) * step(.62, h(cell)) * step(.1, abs(vN.x) + abs(vN.z));
          vec3 base = vec3(.018, .022, .035); vec3 lit = mix(vec3(1., .72, .4), vec3(.6, .8, 1.), h(cell + 7.)) * 1.4;
          gl_FragColor = vec4(base + lit * win * .6, 1.); }`,
    }), 46);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rnd(i * 3) * 0.1, rr = 85 + rnd(i) * 40, hgt = 18 + rnd(i + 50) * 55;
      m4.compose(new THREE.Vector3(Math.cos(a) * rr, hgt / 2 - 1, Math.sin(a) * rr), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)), new THREE.Vector3(8 + rnd(i + 7) * 10, hgt, 8 + rnd(i + 8) * 8));
      city.setMatrixAt(i, m4);
    }
    P.add(city);
    // the night sky: deep blue, the city's orange glow low down, a few stars
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false, depthWrite: false,
      vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 vD; float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        void main(){ float y = vD.y; vec3 c = mix(vec3(.05, .06, .1), vec3(.012, .016, .04), smoothstep(0., .6, y));
          c += vec3(.22, .1, .06) * exp(-max(y, 0.) * 9.) * .7;
          vec3 g = floor(vD * 260.); float s = step(.9965, h(g)) * smoothstep(.05, .4, y); c += vec3(s) * .8;
          gl_FragColor = vec4(c, 1.); }`,
    }));
    P.add(sky);
    this.scene.fog = this.parkFog;

    // rain: thin streaks falling around wherever the camera looks
    const count = 5000, geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) seed.set([rnd(i), rnd(i + 0.3), rnd(i + 0.7), 0.7 + rnd(i + 0.9) * 0.6], i * 4);
    geo.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4));
    geo.instanceCount = count;
    const rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { time: this.uni.time, center: this.uni.center },
      vertexShader: `attribute vec4 seed; uniform float time; uniform vec3 center; varying float vA; varying float vU;
        void main(){ vec3 box = vec3(26., 16., 26.); vec3 p = center + (seed.xyz - .5) * box;
          p.y = center.y - 3. + mod(seed.y * box.y - time * 11. * seed.w, box.y);
          vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 w = p + camR * position.x * .007 + vec3(0., position.y * .8, 0.) + vec3(.06, 0., .02) * position.y;
          vec4 mv = viewMatrix * vec4(w, 1.); vA = smoothstep(40., 4., -mv.z) * smoothstep(2.5, 5., -mv.z); vU = position.y;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: "varying float vA; varying float vU; void main(){ float a = vA * .3 * smoothstep(0., .3, vU) * smoothstep(1., .6, vU); gl_FragColor = vec4(vec3(.62, .72, .95) * a, a); }",
    });
    this.rain = new THREE.Mesh(geo, rainMat); this.rain.frustumCulled = false; this.rain.renderOrder = 8;
    P.add(this.rain);
  }

  // ------------------------------------------------------------------ the domain
  private buildDomain() {
    const D = this.domain, col = this.d.fighterOf("w").color;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false, depthWrite: false,
      uniforms: { time: this.uni.time, col: { value: C(col) }, flash: this.uni.flashSky },
      vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 vD; uniform float time, flash; uniform vec3 col;
        vec3 h3(vec3 p){ p = vec3(dot(p, vec3(127.1,311.7,74.7)), dot(p, vec3(269.5,183.3,246.1)), dot(p, vec3(113.5,271.9,124.6))); return -1. + 2.*fract(sin(p)*43758.5453); }
        float noise(vec3 p){ vec3 i = floor(p), f = fract(p); vec3 u = f*f*(3.-2.*f);
          return mix(mix(mix(dot(h3(i), f), dot(h3(i+vec3(1,0,0)), f-vec3(1,0,0)), u.x), mix(dot(h3(i+vec3(0,1,0)), f-vec3(0,1,0)), dot(h3(i+vec3(1,1,0)), f-vec3(1,1,0)), u.x), u.y),
                     mix(mix(dot(h3(i+vec3(0,0,1)), f-vec3(0,0,1)), dot(h3(i+vec3(1,0,1)), f-vec3(1,0,1)), u.x), mix(dot(h3(i+vec3(0,1,1)), f-vec3(0,1,1)), dot(h3(i+vec3(1,1,1)), f-vec3(1,1,1)), u.x), u.y), u.z); }
        void main(){ vec3 d = normalize(vD);
          vec3 c = mix(vec3(.01, .03, .025), vec3(.0, .004, .006), smoothstep(-.1, .7, d.y));
          float v = 0.; float a = 1.; vec3 p = d * 3.2 + vec3(0., time * .05, 0.);
          for (int i = 0; i < 3; i++) { float r = 1. - abs(noise(p)); v += pow(r, 34.) * a; p *= 2.1; a *= .55; }
          c += col * v * (.8 + 2.5 * flash) + vec3(1.) * pow(v, 3.) * .3;
          c += col * .05 * exp(-abs(d.y) * 6.);
          // a black sun with a burning ring, over his end of the board
          vec3 sun = normalize(vec3(0., .42, -1.)); float s = acos(clamp(dot(d, sun), -1., 1.));
          c = mix(c, vec3(0.), smoothstep(.115, .108, s)); c += col * 3. * exp(-pow((s - .118) / .012, 2.)) + col * .5 * exp(-(s - .11) * 9.) * step(.11, s);
          gl_FragColor = vec4(c, 1.); }`,
    }));
    D.add(sky);
    // the void under the board: a dark floor with a glowing grid
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.ShaderMaterial({
      fog: false, uniforms: { col: { value: C(col) }, time: this.uni.time },
      vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec3 vW; uniform vec3 col; uniform float time;
        void main(){ vec2 g = abs(fract(vW.xz / 3.2 + .5) - .5) / fwidth(vW.xz / 3.2); float line = 1. - min(min(g.x, g.y), 1.);
          float d = length(vW.xz); float fade = exp(-d * .012);
          vec3 c = vec3(.004, .01, .008) + col * line * .35 * fade + col * .06 * exp(-d * .03);
          gl_FragColor = vec4(c, 1.); }`,
    }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -9;
    D.add(floor);
    // floating rocks
    const n = 90;
    this.debris = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: "#1a1f1e", roughness: 0.7, flatShading: true, emissive: C(col), emissiveIntensity: 0.06 }), n);
    this.debris.castShadow = true;
    D.add(this.debris);
    D.visible = false;
  }

  // ------------------------------------------------------------------ the board (built for 1 m squares; scaled each frame)
  private buildBoard(font: string) {
    const B = this.board;
    const cv = document.createElement("canvas"), N = 2048, k = N / 9.6; cv.width = cv.height = N;
    const g = cv.getContext("2d")!, hall = this.d.hall;
    g.fillStyle = hall ? "#e6e2cc" : "#23282c"; g.fillRect(0, 0, N, N);
    g.strokeStyle = hall ? "rgba(60,80,50,0.25)" : "rgba(255,255,255,0.08)"; g.lineWidth = 6; g.strokeRect(0.3 * k, 0.3 * k, 9 * k, 9 * k);
    g.fillStyle = hall ? "#4f6b3c" : "#aab4bd"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 ${Math.round(0.34 * k)}px ${font}`;
    for (let i = 0; i < 8; i++) {
      g.fillText("abcdefgh"[i].toUpperCase(), (0.8 + i + 0.5) * k, 9.2 * k); g.fillText("abcdefgh"[i].toUpperCase(), (0.8 + i + 0.5) * k, 0.4 * k);
      g.fillText(String(8 - i), 0.4 * k, (0.8 + i + 0.5) * k); g.fillText(String(8 - i), 9.2 * k, (0.8 + i + 0.5) * k);
    }
    const print = new THREE.CanvasTexture(cv); print.colorSpace = THREE.SRGBColorSpace; print.anisotropy = 8;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.12, 9.6), [0, 1, 2, 3, 4, 5].map((i) => i === 2 ? new THREE.MeshStandardMaterial({ map: print, roughness: 0.55 }) : new THREE.MeshStandardMaterial({ color: hall ? "#d6d1b8" : "#1a1e22", roughness: 0.6 })));
    frame.receiveShadow = true;
    frame.position.y = -0.072; // top at -1.2 cm, under the squares' faces at 0 frame.receiveShadow = true; frame.castShadow = true;
    B.add(frame);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(9.66, 0.04, 9.66), new THREE.MeshBasicMaterial({ color: C(this.d.fighterOf("w").color).multiplyScalar(2.2), toneMapped: false }));
    edge.position.y = -0.115; edge.name = "edge"; if (!hall) B.add(edge);
    const grain = document.createElement("canvas"); grain.width = grain.height = 256;
    const gg = grain.getContext("2d")!, img = gg.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const v = 232 + rnd(i * 0.37) * 23; img.data.set([v, v, v, 255], i * 4); }
    gg.putImageData(img, 0, 0);
    const gtex = new THREE.CanvasTexture(grain);
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
      const light = (f + r) % 2 === 1;
      const mat = new THREE.MeshStandardMaterial({ color: C(light ? brand.colors.lightSquare : brand.colors.darkSquare).multiplyScalar(light ? 0.92 : 0.9), map: gtex, roughness: 0.62, envMapIntensity: 0.8, emissive: C("#000000") });
      const m = new THREE.Mesh(new THREE.BoxGeometry(hall ? 1 : 0.985, 0.03, hall ? 1 : 0.985), mat);
      m.position.set(f - 3.5, -0.015, 3.5 - r); m.receiveShadow = true;
      B.add(m);
      const name = String.fromCharCode(97 + f) + (r + 1);
      this.squares.set(name, mat);
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), new THREE.MeshBasicMaterial({ color: C("#ff3b30").multiplyScalar(1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      mark.rotation.x = -Math.PI / 2; mark.position.set(f - 3.5, 0.004, 3.5 - r); mark.visible = false;
      B.add(mark); this.marks.set(name, mark);
    }
  }

  // ------------------------------------------------------------------ effects
  private buildFx() {
    const tl = this.d.tl;
    // sparks: little bright streaks that fly off every hit
    this.sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), 900);
    this.sparks.frustumCulled = false; this.sparks.renderOrder = 7;
    this.scene.add(this.sparks);
    // shards: a captured piece bursts
    this.shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.1, flatShading: true }), 400);
    this.shards.castShadow = true; this.shards.frustumCulled = false;
    this.scene.add(this.shards);
    // a shockwave ring on the board under every landing
    for (const h of this.d.impacts) {
      const at = typeof h.at === "string" ? h.at : "e4";
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
        uniforms: { k: { value: 0 }, col: { value: C(h.color).lerp(C("#ffffff"), 0.35).multiplyScalar(h.big ? 3 : 1.6) } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader: `varying vec2 vUv; uniform float k; uniform vec3 col; void main(){ float d = length(vUv); float r = mix(.1, .96, 1.-pow(1.-k, 3.)); float w = mix(.16, .03, k);
          float a = exp(-pow((d-r)/w, 2.)) * pow(1.-k, 1.3) + exp(-d*d*30.) * pow(1.-k, 4.) * .8; if (a < .003) discard; gl_FragColor = vec4(col*a, a); }` });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 6; mesh.visible = false;
      this.scene.add(mesh);
      this.rings.push({ mesh, mat, t: h.t, at, big: h.big });
    }
    // beams: the pin down the e-file, and the mating knight's check
    const beam = (from: string, to: string, color: string, t0: number, t1: number) => {
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
        uniforms: { col: { value: C(color) }, p: { value: 0 }, a: { value: 0 }, time: this.uni.time },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader: `varying vec2 vUv; uniform vec3 col; uniform float p, a, time;
          void main(){ if (vUv.y > p) discard; float e = abs(vUv.x - .5) * 2.; float core = exp(-e*e*18.); float glow = exp(-e*e*3.);
            float flow = .7 + .3 * sin(vUv.y * 60. - time * 30.); float k = (core * 2.2 + glow * .7 * flow) * a; gl_FragColor = vec4((col * 1.8 + vec3(core) * 1.2) * k, k); }` });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.renderOrder = 9; mesh.visible = false; mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.beams.push({ mesh, mat, from, to, t0, t1 });
    };
    for (const f of tl.fx) if (f.type === "beam") { const b = tl.beats[f.beat]; beam(String(f.from), String(f.to), this.d.fighterOf("w").color, f.t, (tl.beats[f.beat + 1]?.t0 ?? b.t1 + 1) + 0.6); }
    if (this.d.mate) { const m = this.d.mate; beam(m.to, m.king!, "#ff3b30", this.d.landing(m) + 0.15, this.d.d1); }
  }

  private auraParticles(id: string, color: string) {
    const n = 220, geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seed.set([rnd(i * 1.3 + id.length), rnd(i * 2.1 + 5), rnd(i * 3.7 + 1), rnd(i * 5.3 + 2)], i * 4);
    geo.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4)); geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { time: this.uni.time, base: { value: new THREE.Vector3() }, aura: { value: 0 }, col: { value: C(color) }, k: { value: 1 } },
      vertexShader: `attribute vec4 seed; uniform float time, aura, k; uniform vec3 base; varying float vA; varying vec2 vQ;
        void main(){ float H = 2.3 * k; float life = fract(seed.y + time * (.35 + seed.w * .4)); float ang = seed.x * 6.283 + time * (.6 + seed.z);
          float r = (.28 + seed.z * .42) * k * (1. + life * .5);
          vec3 p = base + vec3(cos(ang) * r, life * H, sin(ang) * r);
          vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float s = (.025 + seed.w * .05) * k * (1. - life) * (step(.2, seed.x) + .5);
          vec3 w = p + camR * position.x * s + camU * position.y * s * (2. + life * 4.);
          vA = aura * sin(life * 3.1416) * step(seed.x, aura * 1.1 + .05); vQ = position.xy;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: "uniform vec3 col; varying float vA; varying vec2 vQ; void main(){ float d = length(vQ * 2.); float a = vA * smoothstep(1., 0., d); if (a < .003) discard; gl_FragColor = vec4((col * 2.2 + .6) * a, a); }" });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 6;
    this.scene.add(mesh);
    return { mesh, mat, id };
  }

  // ------------------------------------------------------------------ one moment
  private place(t: number, cam: THREE.Vector3) {
    const d = this.d, tl = d.tl, S = d.S(t), dom = d.inDomain(t), hall = d.hall, flash = hall && d.inFlash(t);
    this.uni.time.value = t;
    this.park.visible = !dom && !hall; this.domain.visible = dom;
    this.scene.fog = dom ? null : this.parkFog;
    this.scene.environmentIntensity = dom ? 0.55 : 0.22;
    this.hemi.color.set(dom ? "#2f5d50" : "#41507e"); this.hemi.groundColor.set(dom ? "#050807" : "#0b0a10"); this.hemi.intensity = dom ? 1.4 : 1.0;
    this.moon.color.set(dom ? "#e9fff6" : "#b9c8ff"); this.moon.intensity = dom ? 2.6 : 1.7;
    this.moon.position.set(dom ? -14 : -9, dom ? 30 : 15, dom ? 10 : -7);
    const ext = dom ? 34 : 16; Object.assign(this.moon.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, far: dom ? 120 : 70 }); this.moon.shadow.camera.updateProjectionMatrix();
    this.rimL.intensity = dom ? 2.2 : 0.4; this.rimL.color.set(dom ? d.fighterOf("b").color : "#7a8cff");
    this.fill.intensity = dom ? 0.9 : 0.75;
    this.uni.center.value.set(cam.x, cam.y, cam.z);

    if (hall) this.hallLights(t);
    this.board.scale.setScalar(S); this.board.position.y = d.Y0;
    // squares and marks
    const marks = new Map<string, number>();
    for (const f of tl.fx) if (f.type === "mark") {
      // marks clear when a beam in the same beat takes over, or else when the beat ends
      const beam = tl.fx.find((b) => b.type === "beam" && b.beat === f.beat && b.t > f.t);
      const end = beam ? beam.t + 0.1 : (tl.beats[f.beat + 1]?.t0 ?? f.t + 2) + 0.2;
      (f.squares ?? []).forEach((q, i) => marks.set(q, Math.max(marks.get(q) ?? 0, ramp(t, f.t + i * 0.09, f.t + i * 0.09 + 0.15) * (1 - ramp(t, end - 0.2, end)))));
    }
    for (const [name, mk] of this.marks) { const a = marks.get(name) ?? 0; mk.visible = a > 0.01; (mk.material as THREE.MeshBasicMaterial).opacity = a * (0.55 + 0.15 * Math.sin(t * 9)); }
    for (const [name, mat] of this.squares) {
      // the squares a move flies between light up in the mover's colour
      mat.emissive.setRGB(0, 0, 0);
      for (const p of tl.plies) {
        if (p.to !== name && p.from !== name) continue;
        // in the hall only the flashback's moves light up (the blunder in red), and only while it's on
        if (hall && (!p.flash || !flash)) continue;
        const k = ramp(t, p.t0, p.t0 + 0.2) * (1 - ramp(t, p.t1 + 0.4, p.t1 + 1.2));
        const col = hall && p.badge === "??" ? "#ff3b30" : d.fighterOf(p.color).color;
        if (k > 0) mat.emissive.copy(C(col)).multiplyScalar(k * (p.to === name ? 0.5 : 0.25) * (hall ? 1.4 : 1));
      }
    }

    // pieces
    for (const [id, o] of this.pieces) {
      const q = d.piece(id, t);
      o.group.visible = q.vis;
      if (!q.vis) continue;
      o.group.position.set(q.x, q.y, q.z);
      o.group.rotation.set(0, 0, 0);
      o.group.rotateOnWorldAxis(new THREE.Vector3(Math.cos(q.tiltDir), 0, Math.sin(q.tiltDir)), q.tilt);
      o.group.rotateY(q.ry);
      o.group.scale.set(q.s * (1 + q.squash * 0.6), q.s * (1 - q.squash), q.s * (1 + q.squash * 0.6));
      const col = C(d.fighterOf(o.color).color);
      let danger = 0;
      const sqName = this.squareName(q.x / q.s, q.z / q.s);
      if (sqName && marks.get(sqName)) danger = marks.get(sqName)!;
      for (const m of o.mats) { m.emissive.copy(col).multiplyScalar(q.glow * 0.55); if (danger) m.emissive.lerp(C("#ff2a20"), danger * 0.6).multiplyScalar(1 + danger * 0.2); }
      for (const m of o.ink) m.color.set(danger > 0.3 ? "#ff3b30" : q.glow > 0.3 ? col.getStyle() : o.color === "w" ? "#141820" : "#8a97a6");
      o.light.intensity = q.glow * 5 / Math.max(1, q.s * 0.5);
      o.light.distance = 6 * q.s;
    }

    // fighters
    const glint = (id: string) => {
      const p = d.power; if (!p || p.who !== id) return 0;
      return Math.exp(-Math.pow((t - p.t - 0.05) / 0.09, 2)) * 1.4;
    };
    for (const [id, rig] of this.fighters) {
      if (hall) {
        // the players: gone in the flashback; their hands go where the director sends them
        rig.root.visible = !flash;
        if (!flash) rig.apply(d.pose(id, t), d.place(id, t), d.look(id, t), null, t, 0, 0, 0, d.hands(id, t), 0.22);
        continue;
      }
      const pl = d.place(id, t), pose = d.pose(id, t), opp = d.opponent(id).id;
      const mv = d.moving(t, 0.4, 0.4);
      let look = d.head(opp, t);
      if (mv) { const mp = d.piece(mv.piece, t); look = [mp.x, mp.y + 0.6 * mp.s, mp.z]; }
      const own = tl.plies.find((p) => d.fighterOf(p.color).id === id && t > p.t0 - 0.4 && t < p.t1 + 0.45);
      let cast: { at: [number, number, number]; w: number } | null = null;
      if (own) { const mp = d.piece(own.piece, t); cast = { at: [mp.x, mp.y + 0.5 * mp.s, mp.z], w: ramp(t, own.t0 - 0.38, own.t0 - 0.08) * (1 - ramp(t, own.t1 + 0.1, own.t1 + 0.45)) }; }
      if (dom && d.fighter(id).side === "w") cast = null;
      const aura = d.aura(id, t);
      rig.apply(pose, pl, look, cast, t, aura, d.eyes(id, t), glint(id));
      const chest = d.chest(id, t), l = this.auraLights.get(id)!;
      const bk = d.forward(id, t); l.position.set(chest[0] - bk[0] * 0.6, chest[1] + 0.2, chest[2] - bk[2] * 0.6); l.intensity = aura * (dom ? 14 : 5); l.distance = dom ? 16 : 7;
    }
    this.hall?.update(t, this.fighters);
    for (const a of this.auraFx) {
      const pl = d.place(a.id, t), rig = this.fighters.get(a.id)!;
      a.mat.uniforms.base.value.set(pl.pos[0], pl.pos[1] + d.pose(a.id, t).float - 0.1, pl.pos[2]);
      a.mat.uniforms.aura.value = d.aura(a.id, t); a.mat.uniforms.k.value = rig.k;
    }

    // rings, beams, sparks, shards, debris
    for (const r of this.rings) {
      const k = (t - r.t) / (r.big ? 0.9 : 0.55);
      r.mesh.visible = k > 0 && k < 1;
      if (!r.mesh.visible) continue;
      const [x, y, z] = d.square(r.at, t);
      r.mesh.position.set(x, y + 0.02 * S, z); r.mesh.scale.setScalar(S * (r.big ? 7 : 2.8)); r.mat.uniforms.k.value = clamp(k);
    }
    for (const b of this.beams) {
      const a = ramp(t, b.t0, b.t0 + 0.12) * (1 - ramp(t, b.t1 - 0.25, b.t1));
      b.mesh.visible = a > 0.01;
      if (!b.mesh.visible) continue;
      const A = new THREE.Vector3(...d.square(b.from, t, 0.62)), Bv = new THREE.Vector3(...d.square(b.to, t, 0.62)), L = A.distanceTo(Bv);
      b.mesh.position.copy(A).add(Bv).multiplyScalar(0.5);
      // a flat ribbon along the line, turned to face the camera
      const dir = Bv.clone().sub(A).normalize(), toCam = cam.clone().sub(b.mesh.position).normalize(), side = new THREE.Vector3().crossVectors(dir, toCam).normalize(), n = new THREE.Vector3().crossVectors(side, dir);
      b.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, dir, n));
      b.mesh.scale.set(0.34 * S, L, 1);
      b.mat.uniforms.p.value = 0.5 - 0.5 + ramp(t, b.t0, b.t0 + 0.45); b.mat.uniforms.a.value = a;
    }
    this.poseSparks(t, cam); this.poseShards(t);
    if (dom) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let i = 0; i < this.debris.count; i++) {
        const a = rnd(i) * Math.PI * 2, rr = 18 + rnd(i + 3) * 60, y = -8 + ((rnd(i + 7) * 40 + t * (0.6 + rnd(i + 9) * 1.2)) % 40);
        e.set(t * 0.3 + i, t * 0.2 + i * 2, 0);
        const s = 0.3 + rnd(i + 11) * 1.6;
        m.compose(new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr - 6), q.setFromEuler(e), new THREE.Vector3(s, s * (0.6 + rnd(i) * 0.6), s));
        this.debris.setMatrixAt(i, m);
      }
      this.debris.instanceMatrix.needsUpdate = true;
    }
    this.uni.flashSky.value = Math.max(0, ...d.impacts.map((h) => (t >= h.t && h.big ? Math.exp(-(t - h.t) * 4) : 0)), ramp(t, d.d0 + 0.14, d.d0 + 0.3) * (1 - ramp(t, d.d0 + 0.3, d.d0 + 1.6)));
  }

  /** the hall's light: the lamp over this table, a dim room, a cool rim behind each player; the flashback is the board alone in the dark */
  private hallLights(t: number) {
    const flash = this.d.inFlash(t);
    this.scene.fog = flash ? null : this.hallFog;
    (this.scene.background as THREE.Color).set(flash ? "#020304" : "#07090c");
    this.scene.environmentIntensity = flash ? 0.18 : 0.26;
    this.hemi.color.set("#56606f"); this.hemi.groundColor.set("#140f0b"); this.hemi.intensity = flash ? 0.25 : 0.55;
    this.moon.intensity = 0;
    this.fill.color.set("#ffd2a6"); this.fill.intensity = flash ? 0.15 : 0.32;
    // a rim behind each player is a front light on the other one: kept soft and nearly neutral
    this.rimL.color.set("#b4c2ff"); this.rimL.intensity = flash ? 0 : 0.55;
    this.rimB.color.set("#a8f0cf"); this.rimB.intensity = flash ? 0 : 0.5;
    if (this.hall) this.hall.key.intensity = flash ? 7 : 9;
  }

  private squareName(fx: number, fz: number) {
    const f = Math.round(fx + 3.5), r = Math.round(3.5 - fz);
    return f >= 0 && f < 8 && r >= 0 && r < 8 ? String.fromCharCode(97 + f) + (r + 1) : null;
  }

  private poseSparks(t: number, cam: THREE.Vector3) {
    const d = this.d, m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    let n = 0;
    for (const h of d.impacts) {
      const u = t - h.t;
      if (u < 0 || u > 0.9) continue;
      const at = typeof h.at === "string" ? d.square(h.at, t) : h.at, S = d.S(t), count = h.big ? 160 : h.amp > 0.5 ? 70 : 34;
      for (let i = 0; i < count && n < this.sparks.count; i++, n++) {
        const a = rnd(i + h.t * 7) * Math.PI * 2, up = 0.25 + rnd(i * 3 + h.t) * 0.9, sp = (2.5 + rnd(i * 5 + h.t) * 6) * S * (h.big ? 1.6 : 1);
        const vel = new THREE.Vector3(Math.cos(a) * sp, up * sp, Math.sin(a) * sp);
        const p = new THREE.Vector3(at[0], at[1] + 0.15 * S, at[2]).addScaledVector(vel, u).add(new THREE.Vector3(0, -4.9 * S * u * u, 0));
        p.y = Math.max(p.y, at[1] + (d.hall ? 0.001 : 0.02));
        const v = vel.clone().add(new THREE.Vector3(0, -9.8 * S * u, 0)), len = Math.min(0.5 * S, v.length() * 0.025) + 0.01 * S;
        const life = 1 - clamp(u / (0.35 + rnd(i * 9) * 0.5));
        // a streak along its velocity, facing the camera
        const dir = v.clone().normalize(), toCam = cam.clone().sub(p).normalize(), side = new THREE.Vector3().crossVectors(dir, toCam).normalize(), nrm = new THREE.Vector3().crossVectors(side, dir);
        q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, dir, nrm));
        m.compose(p, q, new THREE.Vector3(0.012 * S * life + 0.0001, len * life + 0.0001, 1));
        this.sparks.setMatrixAt(n, m);
        col.set(i % 3 ? h.color : "#ffffff").multiplyScalar(2.5 * life);
        this.sparks.setColorAt(n, col);
      }
    }
    for (let i = n; i < this.sparks.count; i++) { m.makeScale(0, 0, 0); this.sparks.setMatrixAt(i, m); }
    this.sparks.instanceMatrix.needsUpdate = true; if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true;
  }

  private poseShards(t: number) {
    const d = this.d, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    let n = 0;
    for (const s of d.shards()) {
      const u = t - s.t;
      if (u < 0 || u > 2.2) continue;
      const S = d.S(t), [x, yb, z] = d.square(s.at, t);
      for (let i = 0; i < 60 && n < this.shards.count; i++, n++) {
        const a = rnd(i + s.seed * 13) * Math.PI * 2, sp = (1.2 + rnd(i * 7 + s.seed) * 3.5) * S, up = (1.5 + rnd(i * 3 + s.seed) * 3) * S;
        const y0 = (0.2 + rnd(i * 11) * 1.2) * S;
        const tl = Math.min(u, 1.4);
        let y = yb + y0 + up * tl - 4.9 * S * tl * tl;
        const px = x + Math.cos(a) * sp * tl * 0.9, pz = z + Math.sin(a) * sp * tl * 0.9;
        y = Math.max(y, yb + 0.03 * S);
        e.set(u * (4 + rnd(i) * 8), u * (3 + rnd(i + 1) * 6), i);
        const sz = (0.05 + rnd(i * 5) * 0.12) * S * (1 - ramp(u, 1.5, 2.2));
        m.compose(new THREE.Vector3(px, y, pz), q.setFromEuler(e), new THREE.Vector3(sz, sz * 1.4, sz));
        this.shards.setMatrixAt(n, m);
        col.set(s.color === "w" ? "#e9e7e0" : "#1d2026");
        this.shards.setColorAt(n, col);
      }
    }
    for (let i = n; i < this.shards.count; i++) { m.makeScale(0, 0, 0); this.shards.setMatrixAt(i, m); }
    this.shards.instanceMatrix.needsUpdate = true; if (this.shards.instanceColor) this.shards.instanceColor.needsUpdate = true;
  }

  render(t: number, samples: number, shutter: number) {
    const { r, cam, w, h, d } = this;
    const [A, B] = this.acc;
    let read = A, write = B;
    r.setRenderTarget(read); r.setClearColor(0x000000, 1); r.clear();
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(), right = new THREE.Vector3(), vup = new THREE.Vector3();
    const gold = Math.PI * (3 - Math.sqrt(5));
    // a cut inside the shutter would blur two shots together: keep every sample on this side of it
    const s = d.shot(t), cutAhead = d.nextCut(s);
    // once the spliced video fills the frame the overlay covers everything: skip the 3D
    const clip = d.tl.clip;
    if (clip && t >= clip.fill + 0.02) { r.setRenderTarget(null); r.setClearColor(0x000000, 1); r.clear(); r.getContext().finish(); return; }
    for (let i = 0; i < samples; i++) {
      const n = i + 1;
      let ts = t + shutter * ((((i * 7) % samples) + 0.5) / samples - 0.5);
      if (ts < s.t) ts = s.t; if (ts >= cutAhead) ts = cutAhead - 1e-4;
      const c = d.camera(ts);
      const pos = new THREE.Vector3(...c.pos), target = new THREE.Vector3(...c.target);
      this.place(ts, pos);
      const cup = c.up ? new THREE.Vector3(...c.up) : up;
      fwd.subVectors(target, pos).normalize(); right.crossVectors(fwd, cup).normalize(); vup.crossVectors(right, fwd);
      const lr = c.lens * Math.sqrt((i + 0.5) / samples), la = i * gold;
      const focus = pos.distanceTo(target);
      pos.addScaledVector(right, lr * Math.cos(la)).addScaledVector(vup, lr * Math.sin(la));
      cam.position.copy(pos); cam.up.copy(cup).applyAxisAngle(fwd, c.roll); cam.lookAt(target);
      cam.fov = c.fov;
      // jitter for edges; the lens shift keeps the focus plane still
      const pxShift = 0;
      cam.setViewOffset(w, h, halton(n, 2) - 0.5 + pxShift, halton(n, 3) - 0.5, w, h);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      void focus;
      r.setRenderTarget(this.sampleRT);
      r.render(this.scene, cam);
      const u = (this.addQuad.material as THREE.ShaderMaterial).uniforms;
      u.a.value = read.texture; u.b.value = this.sampleRT.texture; u.k.value = 1 / samples;
      r.setRenderTarget(write); this.addQuad.render(r);
      [read, write] = [write, read];
    }
    // bloom: two widths
    const bu = (this.brightQuad.material as THREE.ShaderMaterial).uniforms; bu.a.value = read.texture;
    const [b0, b1, b2, b3] = this.bloom;
    r.setRenderTarget(b0); this.brightQuad.render(r);
    const lu = (this.blurQuad.material as THREE.ShaderMaterial).uniforms;
    const blur = (src: THREE.WebGLRenderTarget, tmp: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, k: number) => {
      lu.a.value = src.texture; lu.dir.value.set(k / src.width, 0); r.setRenderTarget(tmp); this.blurQuad.render(r);
      lu.a.value = tmp.texture; lu.dir.value.set(0, k / src.height); r.setRenderTarget(dst); this.blurQuad.render(r);
    };
    blur(b0, b1, b0, 1); blur(b0, b1, b0, 2);
    lu.a.value = b0.texture; lu.dir.value.set(1 / b2.width, 0); r.setRenderTarget(b3); this.blurQuad.render(r);
    blur(b3, b2, b3, 2); blur(b3, b2, b3, 3.5);
    const ou = (this.outQuad.material as THREE.ShaderMaterial).uniforms;
    ou.a.value = read.texture; ou.b.value = b0.texture; ou.c.value = b3.texture;
    ou.flash.value = d.flash(t); ou.impact.value = d.impactFrame(t); ou.chroma.value = d.chroma(t); ou.grade.value = d.grade(t);
    ou.exposure.value = d.hall ? 1.04 : d.inDomain(t) ? 1.05 : 1.12; ou.sat.value = d.hall ? 1.05 : d.inDomain(t) ? 1.12 : 1.06;
    ou.memory.value = d.memory(t);
    r.setRenderTarget(null); this.outQuad.render(r);
    r.getContext().finish();
    void smooth; void fileRank;
  }

  dispose() { this.r.dispose(); }
}
