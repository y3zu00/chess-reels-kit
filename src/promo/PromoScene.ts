// A promo's 3D world: a tournament hall (src/promo/Hall.ts) with a real board on the table between two seated players,
// and the flashback (the board alone in the dark, another game on it). Every frame is an average of a few jittered
// samples (motion blur, soft edges, a little depth of field), then bloom, a colour grade, the flashback's memory look and
// its hits (a flash, sparks, an impact frame on a mate) in one last pass.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import brand from "../../brand.json";
import { clamp, ramp } from "../anim";
import { Director, S_HALL, TABLE } from "./direct";
import { FighterRig } from "./Fighter";
import { Hall } from "./Hall";
import type { PromoTimeline } from "./types";

/** the fonts the 3D world prints with: captions-style type, a hand for the scoresheets, the brand's for the phone */
export type SceneFonts = { print: string; hand: string; brand: string };

const MODEL_SQUARE = 0.057888;
const NODE: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const C = (h: string) => new THREE.Color(h);
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

export class PromoScene {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam: THREE.PerspectiveCamera;
  private d: Director;
  private board = new THREE.Group();
  private squares = new Map<string, THREE.MeshStandardMaterial>();
  private pieces = new Map<string, THREE.Group>();
  private fighters = new Map<string, FighterRig>();
  private sparks!: THREE.InstancedMesh;
  private shards!: THREE.InstancedMesh;
  private rings: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; at: string; big: boolean }[] = [];
  // the light: its colours and levels are set for every moment (lights())
  private hemi = new THREE.HemisphereLight("#56606f", "#140f0b", 0.55);
  private fill = new THREE.DirectionalLight("#ffd2a6", 0.32);
  private rimL = new THREE.DirectionalLight("#b4c2ff", 0.55);
  private sampleRT: THREE.WebGLRenderTarget;
  private acc: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private bloom: THREE.WebGLRenderTarget[];
  private addQuad: FullScreenQuad; private brightQuad: FullScreenQuad; private blurQuad: FullScreenQuad; private outQuad: FullScreenQuad;
  private hall!: Hall;
  private rimB = new THREE.DirectionalLight("#a8f0cf", 0.5);
  private fog = new THREE.FogExp2("#0a0d11", 0.085);

  static async load(canvas: HTMLCanvasElement, w: number, h: number, tl: PromoTimeline, url: (p: string) => string, fonts: SceneFonts) {
    const s = new PromoScene(canvas, w, h, tl);
    await s.build(url, fonts);
    return s;
  }

  private constructor(canvas: HTMLCanvasElement, private w: number, private h: number, tl: PromoTimeline) {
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
    this.outQuad = quad(`uniform sampler2D a, b, c; uniform float exposure, chroma, flash, impact, sat, memory;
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
        // cool shadows, warm lights
        col = col * vec3(.97, 1., 1.06) + vec3(-.01, .0, .02) * (1. - l);
        col = mix(col, col*col*(3.-2.*col), .18);
        // a memory: drained to a cold green-grey, the edges dark
        if (memory > 0.) {
          float lm = dot(col, vec3(.2126,.7152,.0722));
          vec3 mono = mix(vec3(lm), col, .3) * vec3(.88, 1.02, 1.) + vec3(0., .014, .01);
          col = mix(col, mono, memory);
          col *= mix(1., mix(.3, 1., smoothstep(1.2, .25, length(q * vec2(1., .78)))), memory);
        }
        // an impact frame: inverted black and white
        if (impact > .5) { float m = step(.33, l); col = impact < 1.5 ? vec3(1. - m) : vec3(m) * vec3(1., .96, .9); }
        col = mix(col, vec3(1.), flash);
        float n = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); col += (n-.5)/255.;
        gl_FragColor = vec4(col, 1.); }`,
      { a: { value: null }, b: { value: null }, c: { value: null }, exposure: { value: 1.04 }, chroma: { value: 0 }, flash: { value: 0 }, impact: { value: 0 }, sat: { value: 1.05 }, memory: { value: 0 } });
  }

  private async build(url: (p: string) => string, fonts: SceneFonts) {
    const gltf = new GLTFLoader(), tl = this.d.tl;
    const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.26;
    this.scene.background = C("#07090c");
    this.scene.add(this.board);

    // ---- light: a dim room, a warm fill, a cool rim behind each player, and the lamp over the table
    this.scene.add(this.hemi);
    this.fill.position.set(7, 9, 12);
    this.scene.add(this.fill, this.fill.target, this.rimL, this.rimL.target);
    this.scene.add(this.rimB, this.rimB.target);
    this.hall = await Hall.build(this.scene, this.d, url, fonts, this.bandTexture());
    // the table's own lamp, straight above it, is the light that matters: it casts the shadows
    const key = this.hall.key;
    key.position.set(0.05, 2.3, 0.12); key.target.position.set(0, TABLE.y, 0);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.004; key.shadow.radius = 4;
    Object.assign(key.shadow.camera, { near: 0.6, far: 3.2 });
    this.rimB.position.set(-2.5, 3.2, 5); this.rimL.position.set(2.5, 3.2, -5);
    this.scene.add(key, key.target);
    this.buildBoard(fonts.print);

    // ---- pieces: a tournament set (glossy plastic, an ink outline)
    const set = await gltf.loadAsync(url("models/chess_set/chess_set.gltf"));
    const proto: Record<string, THREE.Object3D> = {};
    set.scene.traverse((o) => { const m = o.name.match(/^piece_(\w+?)_(white|black)(?:_01)?$/); if (m) proto[m[2][0] + m[1]] = o; });
    for (const p of tl.pieces) {
      const src = proto[p.color + NODE[p.type]];
      if (!src) throw new Error(`no model for ${p.color}${p.type}`);
      const group = new THREE.Group(), inner = src.clone(true), white = p.color === "w";
      inner.position.set(0, 0, 0); inner.scale.setScalar(1 / MODEL_SQUARE);
      inner.rotation.y = (white ? Math.PI : 0) + (p.type === "n" ? (white ? 1 : -1) * 0.7 : 0);
      const add: [THREE.Mesh, THREE.Material][] = [];
      inner.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = new THREE.MeshPhysicalMaterial({ color: C(white ? "#f1efe8" : "#1b1e24"), roughness: white ? 0.38 : 0.3, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 1.2, emissive: C("#000000") });
        mesh.material = m; mesh.castShadow = mesh.receiveShadow = true;
        const line = new THREE.MeshBasicMaterial({ color: C(white ? "#141820" : "#8a97a6"), side: THREE.BackSide });
        line.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${(0.0016).toFixed(5)};`); };
        line.customProgramCacheKey = () => `pink-${white}`;
        add.push([mesh, line]);
      });
      for (const [mesh, line] of add) mesh.add(new THREE.Mesh(mesh.geometry, line));
      group.add(inner); this.scene.add(group);
      this.pieces.set(p.id, group);
    }

    // ---- the players
    for (const f of tl.fighters) {
      const rig = await FighterRig.load(gltf, url(`opponents/${f.model}.glb`), f);
      this.scene.add(rig.root); this.fighters.set(f.id, rig);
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

  // ------------------------------------------------------------------ the board (built for 1 m squares, scaled to a real one)
  private buildBoard(font: string) {
    const B = this.board;
    const cv = document.createElement("canvas"), N = 2048, k = N / 9.6; cv.width = cv.height = N;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#e6e2cc"; g.fillRect(0, 0, N, N);
    g.strokeStyle = "rgba(60,80,50,0.25)"; g.lineWidth = 6; g.strokeRect(0.3 * k, 0.3 * k, 9 * k, 9 * k);
    g.fillStyle = "#4f6b3c"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 ${Math.round(0.34 * k)}px ${font}`;
    for (let i = 0; i < 8; i++) {
      g.fillText("abcdefgh"[i].toUpperCase(), (0.8 + i + 0.5) * k, 9.2 * k); g.fillText("abcdefgh"[i].toUpperCase(), (0.8 + i + 0.5) * k, 0.4 * k);
      g.fillText(String(8 - i), 0.4 * k, (0.8 + i + 0.5) * k); g.fillText(String(8 - i), 9.2 * k, (0.8 + i + 0.5) * k);
    }
    const print = new THREE.CanvasTexture(cv); print.colorSpace = THREE.SRGBColorSpace; print.anisotropy = 8;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.12, 9.6), [0, 1, 2, 3, 4, 5].map((i) => i === 2 ? new THREE.MeshStandardMaterial({ map: print, roughness: 0.55 }) : new THREE.MeshStandardMaterial({ color: "#d6d1b8", roughness: 0.6 })));
    frame.receiveShadow = true;
    frame.position.y = -0.072; // top at -1.2 cm, under the squares' faces at 0 frame.receiveShadow = true; frame.castShadow = true;
    B.add(frame);
    const grain = document.createElement("canvas"); grain.width = grain.height = 256;
    const gg = grain.getContext("2d")!, img = gg.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const v = 232 + rnd(i * 0.37) * 23; img.data.set([v, v, v, 255], i * 4); }
    gg.putImageData(img, 0, 0);
    const gtex = new THREE.CanvasTexture(grain);
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
      const light = (f + r) % 2 === 1;
      const mat = new THREE.MeshStandardMaterial({ color: C(light ? brand.colors.lightSquare : brand.colors.darkSquare).multiplyScalar(light ? 0.92 : 0.9), map: gtex, roughness: 0.62, envMapIntensity: 0.8, emissive: C("#000000") });
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 1), mat);
      m.position.set(f - 3.5, -0.015, 3.5 - r); m.receiveShadow = true;
      B.add(m);
      const name = String.fromCharCode(97 + f) + (r + 1);
      this.squares.set(name, mat);
    }
  }

  // ------------------------------------------------------------------ effects
  private buildFx() {
    // sparks: little bright streaks that fly off every hit (the flashback's captures)
    this.sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), 900);
    this.sparks.frustumCulled = false; this.sparks.renderOrder = 7;
    this.scene.add(this.sparks);
    // shards: a captured piece bursts
    this.shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.1, flatShading: true }), 400);
    this.shards.castShadow = true; this.shards.frustumCulled = false;
    this.scene.add(this.shards);
    // a shockwave ring on the board under every hit
    for (const h of this.d.impacts) {
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
        uniforms: { k: { value: 0 }, col: { value: C(h.color).lerp(C("#ffffff"), 0.35).multiplyScalar(h.big ? 3 : 1.6) } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader: `varying vec2 vUv; uniform float k; uniform vec3 col; void main(){ float d = length(vUv); float r = mix(.1, .96, 1.-pow(1.-k, 3.)); float w = mix(.16, .03, k);
          float a = exp(-pow((d-r)/w, 2.)) * pow(1.-k, 1.3) + exp(-d*d*30.) * pow(1.-k, 4.) * .8; if (a < .003) discard; gl_FragColor = vec4(col*a, a); }` });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 6; mesh.visible = false;
      this.scene.add(mesh);
      this.rings.push({ mesh, mat, t: h.t, at: h.at, big: h.big });
    }
  }

  // ------------------------------------------------------------------ one moment
  private place(t: number) {
    const d = this.d, tl = d.tl, flash = d.inFlash(t);
    this.lights(flash);
    this.board.scale.setScalar(S_HALL); this.board.position.y = d.Y0;
    // squares
    for (const [name, mat] of this.squares) {
      // in the flashback its moves' squares light up in the mover's colour (the blunder in red)
      mat.emissive.setRGB(0, 0, 0);
      for (const p of tl.plies) {
        if (p.to !== name && p.from !== name) continue;
        if (!p.flash || !flash) continue;
        const k = ramp(t, p.t0, p.t0 + 0.2) * (1 - ramp(t, p.t1 + 0.4, p.t1 + 1.2));
        const col = p.badge === "??" ? "#ff3b30" : d.fighterOf(p.color).color;
        if (k > 0) mat.emissive.copy(C(col)).multiplyScalar(k * (p.to === name ? 0.5 : 0.25) * 1.4);
      }
    }

    // pieces
    for (const [id, g] of this.pieces) {
      const q = d.piece(id, t);
      g.visible = q.vis;
      if (!q.vis) continue;
      g.position.set(q.x, q.y, q.z);
      g.rotation.set(0, 0, 0);
      g.rotateOnWorldAxis(new THREE.Vector3(Math.cos(q.tiltDir), 0, Math.sin(q.tiltDir)), q.tilt);
      g.scale.set(q.s * (1 + q.squash * 0.6), q.s * (1 - q.squash), q.s * (1 + q.squash * 0.6));
    }

    // the players: gone in the flashback; their hands go where the director sends them
    for (const [id, rig] of this.fighters) {
      rig.root.visible = !flash;
      if (!flash) rig.apply(d.pose(id, t), d.place(id), d.look(id, t), d.hands(id, t), 0.22);
    }
    this.hall.update(t, this.fighters);

    // the rings under the hits
    for (const r of this.rings) {
      const k = (t - r.t) / (r.big ? 0.9 : 0.55);
      r.mesh.visible = k > 0 && k < 1;
      if (!r.mesh.visible) continue;
      const [x, y, z] = d.square(r.at), S = S_HALL;
      r.mesh.position.set(x, y + 0.02 * S, z); r.mesh.scale.setScalar(S * (r.big ? 7 : 2.8)); r.mat.uniforms.k.value = clamp(k);
    }
  }

  /** the light: the lamp over this table, a dim room, a cool rim behind each player; the flashback is the board alone in the dark */
  private lights(flash: boolean) {
    this.scene.fog = flash ? null : this.fog;
    (this.scene.background as THREE.Color).set(flash ? "#020304" : "#07090c");
    this.scene.environmentIntensity = flash ? 0.18 : 0.26;
    this.hemi.color.set("#56606f"); this.hemi.groundColor.set("#140f0b"); this.hemi.intensity = flash ? 0.25 : 0.55;
    this.fill.color.set("#ffd2a6"); this.fill.intensity = flash ? 0.15 : 0.32;
    // a rim behind each player is a front light on the other one: kept soft and nearly neutral
    this.rimL.color.set("#b4c2ff"); this.rimL.intensity = flash ? 0 : 0.55;
    this.rimB.color.set("#a8f0cf"); this.rimB.intensity = flash ? 0 : 0.5;
    this.hall.key.intensity = flash ? 7 : 9;
  }

  private poseSparks(t: number, cam: THREE.Vector3) {
    const d = this.d, m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    let n = 0;
    for (const h of d.impacts) {
      const u = t - h.t;
      if (u < 0 || u > 0.9) continue;
      const at = d.square(h.at), S = S_HALL, count = h.big ? 160 : h.amp > 0.5 ? 70 : 34;
      for (let i = 0; i < count && n < this.sparks.count; i++, n++) {
        const a = rnd(i + h.t * 7) * Math.PI * 2, up = 0.25 + rnd(i * 3 + h.t) * 0.9, sp = (2.5 + rnd(i * 5 + h.t) * 6) * S * (h.big ? 1.6 : 1);
        const vel = new THREE.Vector3(Math.cos(a) * sp, up * sp, Math.sin(a) * sp);
        const p = new THREE.Vector3(at[0], at[1] + 0.15 * S, at[2]).addScaledVector(vel, u).add(new THREE.Vector3(0, -4.9 * S * u * u, 0));
        p.y = Math.max(p.y, at[1] + 0.001);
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
      const S = S_HALL, [x, yb, z] = d.square(s.at);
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
      this.place(ts); this.poseSparks(ts, pos); this.poseShards(ts);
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
    ou.flash.value = d.flash(t); ou.impact.value = d.impactFrame(t); ou.chroma.value = d.chroma(t); ou.memory.value = d.memory(t);
    r.setRenderTarget(null); this.outQuad.render(r);
    r.getContext().finish();
  }

  dispose() { this.r.dispose(); }
}
