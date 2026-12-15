// The hall set: a tournament hall at night, every table under its own lamp, and the props a player touches at the board
// (the scoresheet and pen, the chess clock, an old marked-up scoresheet, a phone). Everything here is placed from the
// director each frame, so any frame renders on its own.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import brand from "../../brand.json";
import { clamp, ramp } from "../anim";
import { CLOCK, Director, HIP, PHONE, TABLE, type Frame } from "./direct";
import type { FighterRig } from "./Fighter";
import { drawSheet, SHEET } from "./sheet";

const C = (h: string) => new THREE.Color(h);
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const V = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const place = (o: THREE.Object3D, f: Frame) => { o.matrixAutoUpdate = false; o.matrix.makeBasis(V(f.x), V(f.y), V(f.z)).setPosition(V(f.pos)); o.matrixWorldNeedsUpdate = true; };
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const hms = (s: number) => { const x = Math.max(0, Math.floor(s)); return `${Math.floor(x / 3600)}:${String(Math.floor(x / 60) % 60).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };

type Paper = { mesh: THREE.Mesh; tex: THREE.CanvasTexture; g: CanvasRenderingContext2D; key: string };

export class Hall {
  /** the room and the other tables (gone in the flashback) */
  readonly env = new THREE.Group();
  /** this table, its chairs and props (gone in the flashback) */
  readonly near = new THREE.Group();
  readonly key: THREE.SpotLight;
  private sheet?: Paper;
  private old?: THREE.Mesh;
  private pen?: THREE.Group;
  private clockTex?: { tex: THREE.CanvasTexture; g: CanvasRenderingContext2D; key: string };
  private buttons: Record<"w" | "b", THREE.Mesh> = {} as never;
  private phone?: { group: THREE.Group; tex: THREE.CanvasTexture; g: CanvasRenderingContext2D; key: string };
  private logo?: HTMLImageElement;

  private constructor(private d: Director, private fonts: { print: string; hand: string; brand: string }) {
    this.key = new THREE.SpotLight("#ffe2bd", 9, 0, 0.72, 0.75, 2);
  }

  static async build(scene: THREE.Scene, d: Director, url: (p: string) => string, fonts: { print: string; hand: string; brand: string }, grad: THREE.Texture) {
    const h = new Hall(d, fonts);
    scene.add(h.env, h.near);
    h.room(grad);
    await h.table(url);
    h.props(grad);
    if (d.tl.props?.phone) {
      h.logo = new Image(); h.logo.src = url(brand.logo);
      await h.logo.decode().catch(() => { h.logo = undefined; });
    }
    return h;
  }

  // ------------------------------------------------------------------ the room
  private room(grad: THREE.Texture) {
    const E = this.env;
    // carpet: dark green-grey with a small woven diamond
    const cv = canvas(256, 256), g = cv.getContext("2d")!;
    g.fillStyle = "#16201d"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${rnd(i) > 0.5 ? "255,255,255" : "0,0,0"},${0.02 + rnd(i * 3) * 0.03})`; g.fillRect(rnd(i * 5) * 256, rnd(i * 7) * 256, 2, 2); }
    g.strokeStyle = "rgba(120,170,140,0.10)"; g.lineWidth = 3;
    for (let k = -256; k < 512; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 256, 256); g.stroke(); g.beginPath(); g.moveTo(k + 256, 0); g.lineTo(k, 256); g.stroke(); }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(24, 24); map.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0.2 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; E.add(floor);
    // the walls: dark panels, tall night windows down the sides, a lit banner at each end
    const wall = new THREE.MeshStandardMaterial({ color: "#0f1318", roughness: 0.85 });
    for (const [x, z, ry, w] of [[0, -11, 0, 26], [0, 11, Math.PI, 26], [-12, 0, Math.PI / 2, 24], [12, 0, -Math.PI / 2, 24]] as const) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 8), wall); m.position.set(x, 4, z); m.rotation.y = ry; E.add(m);
    }
    const glass = new THREE.MeshBasicMaterial({ color: C("#22364d").multiplyScalar(0.55), toneMapped: false });
    for (const sx of [-1, 1]) for (let i = -4; i <= 4; i++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 4.6), glass); win.position.set(sx * 11.95, 3.4, i * 2.4); win.rotation.y = -sx * Math.PI / 2; E.add(win);
    }
    const bc = canvas(1024, 192), bg = bc.getContext("2d")!;
    bg.fillStyle = "#0d1a14"; bg.fillRect(0, 0, 1024, 192);
    bg.fillStyle = brand.colors.accent; bg.fillRect(0, 176, 1024, 16);
    bg.fillStyle = "#e9f2ec"; bg.font = `900 96px ${this.fonts.print}`; bg.textAlign = "center"; bg.textBaseline = "middle"; bg.fillText("OPEN CHAMPIONSHIP", 512, 72);
    bg.fillStyle = "#8fb8a2"; bg.font = `800 40px ${this.fonts.print}`; bg.fillText("ROUND 7", 512, 146);
    const btex = new THREE.CanvasTexture(bc); btex.colorSpace = THREE.SRGBColorSpace;
    for (const z of [-10.9, 10.9]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.31), new THREE.MeshBasicMaterial({ map: btex, toneMapped: false, color: C("#ffffff").multiplyScalar(0.7) }));
      b.position.set(0, 4.3, z); b.rotation.y = z > 0 ? Math.PI : 0; E.add(b);
    }

    // the other tables, each with its board, clock, lamp and two players bent over their game
    const spots: [number, number][] = [];
    for (const z of [-5.2, -2.6, 0, 2.6, 5.2]) for (const x of [-6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6]) if (x || z) spots.push([x, z]);
    const n = spots.length, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number) => { const i = new THREE.InstancedMesh(geo, mat, count); i.castShadow = false; i.receiveShadow = true; E.add(i); return i; };
    const tops = inst(new THREE.BoxGeometry(TABLE.w, 0.04, TABLE.d), new THREE.MeshStandardMaterial({ color: "#3a2a20", roughness: 0.6 }), n);
    const bcv = canvas(64, 64), bgx = bcv.getContext("2d")!;
    bgx.fillStyle = "#d9d6c0"; bgx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { bgx.fillStyle = (i + j) % 2 ? brand.colors.darkSquare : brand.colors.lightSquare; bgx.fillRect(4 + i * 7, 4 + j * 7, 7, 7); }
    const btx = new THREE.CanvasTexture(bcv); btx.colorSpace = THREE.SRGBColorSpace;
    const boards = inst(new THREE.BoxGeometry(0.52, 0.008, 0.52), [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshStandardMaterial(i === 2 ? { map: btx, roughness: 0.7 } : { color: "#cfcbb2" })) as unknown as THREE.Material, n);
    const clocks = inst(new THREE.BoxGeometry(CLOCK.w, CLOCK.h, CLOCK.l), new THREE.MeshStandardMaterial({ color: "#15181d", roughness: 0.5 }), n);
    const toon = new THREE.MeshToonMaterial({ color: "#2b323c", gradientMap: grad });
    const bodies = inst(new THREE.CapsuleGeometry(0.17, 0.36, 4, 10), toon, n * 2), heads = inst(new THREE.SphereGeometry(0.1, 14, 10), toon, n * 2);
    const seats = inst(new THREE.BoxGeometry(0.44, 0.48, 0.05), new THREE.MeshStandardMaterial({ color: "#1d2128", roughness: 0.8 }), n * 2);
    const shade = inst(new THREE.ConeGeometry(0.26, 0.2, 20, 1, true), new THREE.MeshStandardMaterial({ color: "#1a1d22", roughness: 0.6, side: THREE.DoubleSide }), n + 1);
    const bulbs = inst(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: C("#ffd9a8").multiplyScalar(2.2), toneMapped: false, side: THREE.DoubleSide }), n + 1);
    let k = 0;
    spots.forEach(([x, z], i) => {
      const y = (a: number) => a;
      tops.setMatrixAt(i, m4.makeTranslation(x, TABLE.y - 0.02, z));
      boards.setMatrixAt(i, m4.compose(new THREE.Vector3(x, TABLE.y + 0.004, z), q.setFromEuler(e.set(0, (rnd(i) - 0.5) * 0.06, 0)), new THREE.Vector3(1, 1, 1)));
      clocks.setMatrixAt(i, m4.makeTranslation(x + CLOCK.at[0], TABLE.y + CLOCK.h / 2, z + CLOCK.at[1]));
      for (const side of [-1, 1]) {
        const empty = rnd(i * 7 + side) < 0.12, lean = 0.12 + rnd(i * 3 + side) * 0.22, pz = z + side * HIP;
        seats.setMatrixAt(k, m4.makeTranslation(x, 0.72, pz + side * 0.24));
        if (empty) { bodies.setMatrixAt(k, m4.makeScale(0, 0, 0)); heads.setMatrixAt(k, m4.makeScale(0, 0, 0)); k++; continue; }
        bodies.setMatrixAt(k, m4.compose(new THREE.Vector3(x + (rnd(i + side) - 0.5) * 0.1, y(0.86), pz - side * Math.sin(lean) * 0.25), q.setFromEuler(e.set(-side * lean, 0, (rnd(i * 5 + side) - 0.5) * 0.1)), new THREE.Vector3(1, 1, 0.8)));
        heads.setMatrixAt(k, m4.makeTranslation(x + (rnd(i + side) - 0.5) * 0.1, 1.27, pz - side * (Math.sin(lean) * 0.5 + 0.02)));
        k++;
      }
      shade.setMatrixAt(i, m4.makeTranslation(x, 2.45, z)); bulbs.setMatrixAt(i, m4.compose(new THREE.Vector3(x, 2.351, z), q.setFromEuler(e.set(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)));
    });
    // this table's lamp, too
    shade.setMatrixAt(n, m4.makeTranslation(0, 2.45, 0)); bulbs.setMatrixAt(n, m4.compose(new THREE.Vector3(0, 2.351, 0), q.setFromEuler(e.set(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)));
    for (const i of [tops, boards, clocks, bodies, heads, seats, shade, bulbs]) i.instanceMatrix.needsUpdate = true;
    // the other tables' pools of light, as faint glows on their tops (real lights there would cost too much)
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshBasicMaterial({ color: C("#ffcf96"), transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const pools = new THREE.InstancedMesh(pool.geometry, pool.material, n);
    spots.forEach(([x, z], i) => pools.setMatrixAt(i, m4.compose(new THREE.Vector3(x, TABLE.y + 0.012, z), q.setFromEuler(e.set(-Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1))));
    E.add(pools);
  }

  // ------------------------------------------------------------------ this table and its chairs
  private async table(url: (p: string) => string) {
    const N = this.near, d = this.d;
    const load = (f: string) => new THREE.TextureLoader().loadAsync(url(`textures/${f}`)).catch(() => null);
    const [diff, nor, rough] = await Promise.all([load("walnut_veneer_02_diff.jpg"), load("walnut_veneer_02_nor.jpg"), load("walnut_veneer_02_rough.jpg")]);
    for (const t of [diff, nor, rough]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.2, 0.7); t.anisotropy = 8; }
    if (diff) diff.colorSpace = THREE.SRGBColorSpace;
    const wood = new THREE.MeshStandardMaterial({ color: diff ? "#c9a88c" : "#4a3324", map: diff, normalMap: nor, roughnessMap: rough, roughness: 0.75, envMapIntensity: 0.5 });
    const top = new THREE.Mesh(new RoundedBoxGeometry(TABLE.w, 0.04, TABLE.d, 2, 0.008), wood);
    top.position.y = TABLE.y - 0.02; top.receiveShadow = true; top.castShadow = true; N.add(top);
    const metal = new THREE.MeshStandardMaterial({ color: "#191b1f", roughness: 0.45, metalness: 0.6 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, TABLE.y - 0.04, 0.045), metal); leg.position.set(x * (TABLE.w / 2 - 0.06), (TABLE.y - 0.04) / 2, z * (TABLE.d / 2 - 0.06)); leg.castShadow = true; N.add(leg);
    }
    const apron = new THREE.Mesh(new THREE.BoxGeometry(TABLE.w - 0.1, 0.08, TABLE.d - 0.1), metal); apron.position.y = TABLE.y - 0.08; N.add(apron);
    // the board number, on a little tent card at the end of the table
    const nc = canvas(256, 160), ng = nc.getContext("2d")!;
    ng.fillStyle = "#f2efe6"; ng.fillRect(0, 0, 256, 160); ng.fillStyle = "#1d2a24"; ng.textAlign = "center"; ng.textBaseline = "middle";
    ng.font = `800 34px ${this.fonts.print}`; ng.fillText("BOARD", 128, 40); ng.font = `900 92px ${this.fonts.print}`; ng.fillText("4", 128, 108);
    const ntex = new THREE.CanvasTexture(nc); ntex.colorSpace = THREE.SRGBColorSpace;
    const card = new THREE.Group();
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.065), new THREE.MeshStandardMaterial({ map: ntex, roughness: 0.8, side: THREE.DoubleSide })); p.position.set(s * 0.012, 0.03, 0); p.rotation.set(0, s * Math.PI / 2, s * -0.36); card.add(p); }
    card.position.set(-0.53, TABLE.y, 0); card.rotation.y = 0; N.add(card);
    // the chairs
    const cloth = new THREE.MeshStandardMaterial({ color: "#252a33", roughness: 0.9 });
    for (const f of d.fighters) {
      const { pos } = d.place(f.id, 0), F = d.forward(f.id, 0), chair = new THREE.Group();
      const seat = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.06, 0.44, 2, 0.02), cloth); seat.position.set(0, 0.43, 0); chair.add(seat);
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.46, 0.05, 2, 0.02), cloth); back.position.set(0, 0.74, -0.23); back.rotation.x = -0.1; chair.add(back);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 8), metal); l.position.set(x * 0.2, 0.2, z * 0.19); chair.add(l); }
      chair.traverse((o) => { (o as THREE.Mesh).castShadow = (o as THREE.Mesh).receiveShadow = true; });
      chair.position.set(pos[0] - F[0] * 0.05, 0, pos[2] - F[2] * 0.05); chair.rotation.y = Math.atan2(F[0], F[2]);
      N.add(chair);
    }
  }

  // ------------------------------------------------------------------ the props
  private props(grad: THREE.Texture) {
    const N = this.near, d = this.d, P = d.tl.props ?? {};
    const paper = (draw: (g: CanvasRenderingContext2D) => void) => {
      const cv = canvas(SHEET.W, SHEET.H), g = cv.getContext("2d")!; draw(g);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
      // paper under a lamp blows out: a little grey keeps the ink and the print readable
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SHEET.w, SHEET.h), new THREE.MeshStandardMaterial({ map: tex, color: "#bdb8ad", roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.2 }));
      mesh.receiveShadow = true; mesh.castShadow = true;
      return { mesh, tex, g };
    };
    const { print, hand } = this.fonts;
    if (P.sheet) {
      const s = P.sheet, p = paper((g) => drawSheet(g, s, hand, print, s.moves.length));
      this.sheet = { ...p, key: "" }; N.add(p.mesh); place(p.mesh, d.sheet()!);
      // a clipboard under it
      const f = d.sheet()!, board = new THREE.Mesh(new RoundedBoxGeometry(SHEET.w + 0.016, 0.004, SHEET.h + 0.03, 2, 0.002), new THREE.MeshStandardMaterial({ color: "#2a2722", roughness: 0.6 }));
      place(board, { ...f, pos: d.on(f, 0, 0.008, -0.0025), y: f.z, z: f.y.map((v) => -v) as Frame["z"] });
      board.receiveShadow = true; N.add(board);
      const clip = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.008, 0.022, 2, 0.003), new THREE.MeshStandardMaterial({ color: "#b8bec6", metalness: 0.9, roughness: 0.3 }));
      place(clip, { ...f, pos: d.on(f, 0, SHEET.h / 2 + 0.002, 0.003), y: f.z, z: f.y.map((v) => -v) as Frame["z"] });
      N.add(clip);
      // the opponent's sheet: the same game, in their own hand, by their right hand
      const opp = d.opponent(s.who).id, q = paper((g) => drawSheet(g, { ...s, who: opp }, hand, print, s.moves.length));
      const R = d.right(opp, 0), F = d.forward(opp, 0), c = Math.cos(0.1), sn = Math.sin(0.1);
      place(q.mesh, { pos: d.tablePoint(opp, 0.4, 0.2, 0.0007), x: [R[0] * c + F[0] * sn, 0, R[2] * c + F[2] * sn], y: [F[0] * c - R[0] * sn, 0, F[2] * c - R[2] * sn], z: [0, 1, 0] });
      N.add(q.mesh);
      this.pen = this.makePen(); N.add(this.pen);
      // their pen, lying beside their sheet
      const pen2 = this.makePen(), axis = V([R[0] * 0.5 + F[0] * 0.866, 0, R[2] * 0.5 + F[2] * 0.866]).normalize();
      const side = new THREE.Vector3().crossVectors(axis, V([0, 1, 0])).normalize(), fwd = new THREE.Vector3().crossVectors(side, axis);
      pen2.matrix.makeBasis(side, axis, fwd).setPosition(V(d.tablePoint(opp, 0.5, 0.1, 0.0045)));
      N.add(pen2);
    }
    if (P.oldSheet) {
      const s = P.oldSheet, p = paper((g) => drawSheet(g, s, hand, print, s.moves.length));
      this.old = p.mesh; N.add(p.mesh);
      // two more old games under it
      for (const [i, dx, dz, r] of [[1, 0.006, -0.004, 0.05], [2, -0.005, 0.006, -0.07]] as const) {
        const u = paper((g) => drawSheet(g, { ...s, mark: undefined, result: i === 1 ? "½-½" : "1-0", moves: s.moves.slice(0, 14 + i * 6) }, hand, print, 14 + i * 6));
        const f = d.oldSheet(0)!, c = Math.cos(r), sn = Math.sin(r);
        place(u.mesh, { pos: [f.pos[0] + dx, f.pos[1] - 0.0007 * i, f.pos[2] + dz], x: [f.x[0] * c + f.y[0] * sn, 0, f.x[2] * c + f.y[2] * sn], y: [f.y[0] * c - f.x[0] * sn, 0, f.y[2] * c - f.x[2] * sn], z: [0, 1, 0] });
        N.add(u.mesh);
      }
    }
    if (P.clock) {
      const body = new THREE.Mesh(new RoundedBoxGeometry(CLOCK.w, CLOCK.h, CLOCK.l, 3, 0.008), new THREE.MeshStandardMaterial({ color: "#16191e", roughness: 0.45, metalness: 0.15 }));
      body.position.set(CLOCK.at[0], TABLE.y + CLOCK.h / 2, CLOCK.at[1]); body.castShadow = body.receiveShadow = true; N.add(body);
      // the faces: one display per player, on the side that faces out from the board
      const cv = canvas(768, 192), g = cv.getContext("2d")!, tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      this.clockTex = { tex, g, key: "" };
      const face = new THREE.Mesh(new THREE.PlaneGeometry(CLOCK.l * 0.88, CLOCK.h * 0.6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      face.position.set(CLOCK.at[0] + CLOCK.w / 2 + 0.0008, TABLE.y + CLOCK.h * 0.52, CLOCK.at[1]); face.rotation.y = Math.PI / 2; N.add(face);
      for (const side of ["w", "b"] as const) {
        const b = new THREE.Mesh(new RoundedBoxGeometry(0.045, 0.016, 0.06, 2, 0.006), new THREE.MeshStandardMaterial({ color: side === "w" ? "#d9dde2" : "#2a2f36", roughness: 0.4 }));
        b.castShadow = true; N.add(b); this.buttons[side] = b;
      }
    }
    if (P.phone) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(new RoundedBoxGeometry(PHONE.w, PHONE.h, PHONE.d, 4, 0.0035), new THREE.MeshStandardMaterial({ color: "#1b1e23", roughness: 0.35, metalness: 0.6 }));
      body.castShadow = true; group.add(body);
      const cv = canvas(540, 960), g = cv.getContext("2d")!, tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(PHONE.sw, PHONE.sh), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      screen.position.set(0, PHONE.sy, PHONE.d / 2 + 0.0004); group.add(screen);
      const cam = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.03, 0.003, 2, 0.006), new THREE.MeshStandardMaterial({ color: "#2b2f36", roughness: 0.3, metalness: 0.5 }));
      cam.position.set(-0.018, PHONE.h / 2 - 0.022, -PHONE.d / 2 - 0.0012); group.add(cam);
      group.visible = false; N.add(group);
      this.phone = { group, tex, g, key: "" };
    }
    void grad;
  }

  private makePen() {
    const pen = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 0.118, 12), new THREE.MeshStandardMaterial({ color: "#1c2a5c", roughness: 0.35, metalness: 0.2 }));
    body.position.y = 0.022 + 0.059; pen.add(body);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.004, 0.024, 12), new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.8 }));
    grip.position.y = 0.012 + 0.0035; pen.add(grip);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0034, 0.0075, 12), new THREE.MeshStandardMaterial({ color: "#c7ccd3", metalness: 0.9, roughness: 0.25 }));
    tip.rotation.x = Math.PI; tip.position.y = 0.00375; pen.add(tip);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.04, 0.0012), new THREE.MeshStandardMaterial({ color: "#c7ccd3", metalness: 0.9, roughness: 0.25 }));
    clip.position.set(0, 0.115, 0.0052); pen.add(clip);
    pen.traverse((o) => { (o as THREE.Mesh).castShadow = true; });
    pen.matrixAutoUpdate = false;
    return pen;
  }

  // ------------------------------------------------------------------ each frame
  update(t: number, rigs: Map<string, FighterRig>) {
    const d = this.d, flash = d.inFlash(t);
    this.env.visible = this.near.visible = !flash;
    if (flash) return;
    const P = d.tl.props ?? {};
    // the scoresheet: redrawn while the pen moves
    if (this.sheet && P.sheet) {
      const w = d.writing(t), key = `${d.written(t)}|${w && t >= w.w0 && t < w.w1 ? Math.round(w.p * 90) : "-"}`;
      if (key !== this.sheet.key) {
        this.sheet.key = key;
        const moves = [...P.sheet.moves, ...d.writes.filter((q) => t >= q.w1).map((q) => q.text)];
        drawSheet(this.sheet.g, { ...P.sheet, moves }, this.fonts.hand, this.fonts.print, moves.length, w && t >= w.w0 && t < w.w1 ? { ply: w.ply, text: w.text, p: w.p } : undefined);
        this.sheet.tex.needsUpdate = true;
      }
    }
    if (this.old) place(this.old, d.oldSheet(t)!);
    // the pen: in the fingers while it writes, lying on the sheet otherwise
    if (this.pen && P.sheet) {
      const p = d.penTip(t)!, rig = rigs.get(P.sheet.who), sh = d.sheet()!;
      let axis = V(sh.x).multiplyScalar(0.45).add(V(sh.y).multiplyScalar(0.89)).normalize(), tip = V(p.tip);
      const w = d.writing(t), hold = w ? ramp(t, w.w0 - 0.32, w.w0 - 0.08) * (1 - ramp(t, w.w1 + 0.15, w.w1 + 0.45)) : 0;
      if (rig && hold > 0) {
        const grip = rig.bonePos("index_02_r").lerp(rig.bonePos("thumb_03_r"), 0.5);
        const held = grip.clone().sub(tip).normalize();
        axis = axis.lerp(held, hold).normalize();
      }
      const side = new THREE.Vector3().crossVectors(axis, V(sh.z)).normalize(), fwd = new THREE.Vector3().crossVectors(side, axis);
      this.pen.matrix.makeBasis(side, axis, fwd).setPosition(tip.add(V(sh.z).multiplyScalar(0.0001)));
      this.pen.matrixWorldNeedsUpdate = true;
    }
    // the clock: its two times, and the buttons
    if (this.clockTex) {
      const c = d.clock(t), key = `${hms(c.w)}|${hms(c.b)}|${c.running}`;
      if (key !== this.clockTex.key) { this.clockTex.key = key; this.drawClock(this.clockTex.g, c.w, c.b, c.running); this.clockTex.tex.needsUpdate = true; }
      for (const side of ["w", "b"] as const) { const b = d.button(side, t); this.buttons[side].position.set(b[0], b[1] - 0.008, b[2]); }
    }
    // the phone
    if (this.phone) {
      const f = d.phone(t);
      this.phone.group.visible = !!f;
      if (f) {
        place(this.phone.group, f);
        const key = (Math.round(t * 30) / 30).toFixed(3);
        if (key !== this.phone.key) { this.phone.key = key; this.drawScreen(this.phone.g, t); this.phone.tex.needsUpdate = true; }
      }
    }
  }

  private drawClock(g: CanvasRenderingContext2D, w: number, b: number, running: "w" | "b") {
    const W = 768, H = 192;
    g.fillStyle = "#101317"; g.fillRect(0, 0, W, H);
    // seen from outside the board, White's side of the clock is on the left
    for (const [side, x] of [["w", 16], ["b", W / 2 + 8]] as const) {
      const on = running === side;
      g.fillStyle = on ? "#b9c7b0" : "#8e9a88"; g.fillRect(x, 22, W / 2 - 24, H - 44);
      g.fillStyle = "rgba(0,0,0,.08)"; g.fillRect(x, 22, W / 2 - 24, 10);
      g.fillStyle = "#1d2420"; g.font = `800 86px ${this.fonts.print}`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(hms(side === "w" ? w : b), x + (W / 2 - 24) / 2, H / 2 + 4);
      if (on) { g.beginPath(); g.moveTo(x + 14, 40); g.lineTo(x + 34, 52); g.lineTo(x + 14, 64); g.fill(); }
    }
  }

  /** the phone's screen: the home screen, the tap on the app, the app opening */
  private drawScreen(g: CanvasRenderingContext2D, t: number) {
    const W = 540, H = 960, d = this.d, tap = d.tap ?? Infinity;
    const ix = W / 2 + (Director.ICON[0] / PHONE.sw) * W, iy = H / 2 - (Director.ICON[1] / PHONE.sh) * H, isz = 132;
    // home screen
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0c1f17"); bg.addColorStop(0.55, "#0f1216"); bg.addColorStop(1, "#090b0e");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2, H * 0.3, 0, W / 2, H * 0.3, W * 0.9); glow.addColorStop(0, "rgba(63,185,80,.22)"); glow.addColorStop(1, "rgba(63,185,80,0)");
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.fillStyle = "#e8eef0"; g.font = `700 26px ${this.fonts.print}`; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("21:47", 34, 34);
    g.fillRect(W - 74, 24, 40, 20); g.fillStyle = "#0f1216"; g.fillRect(W - 72, 26, 26, 16);
    g.fillStyle = "#e8eef0"; g.font = `800 104px ${this.fonts.print}`; g.textAlign = "center"; g.fillText("21:47", W / 2, 196);
    g.font = `600 30px ${this.fonts.print}`; g.fillStyle = "rgba(232,238,240,.75)"; g.fillText("Sunday, Round 7 done", W / 2, 268);
    const round = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
    const tones = ["#2d3a46", "#3a2f45", "#24403a", "#45372a", "#2a3550", "#3f2c33", "#2c4446", "#3b3f2a"];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { g.fillStyle = tones[(r * 4 + c) % 8]; round(48 + c * 118, 330 + r * 0 + (r ? 520 : 0), 90, 90, 22); g.fill(); }
    // the app, big in the middle, with its name
    const press = 1 - 0.1 * Math.sin(Math.PI * clamp((t - tap + 0.08) / 0.2)), s = isz * press;
    g.save(); g.shadowColor = "rgba(63,185,80,.55)"; g.shadowBlur = 40;
    g.fillStyle = "#0f1216"; round(ix - s / 2, iy - s / 2, s, s, s * 0.24); g.fill(); g.restore();
    g.strokeStyle = "rgba(63,185,80,.8)"; g.lineWidth = 3; round(ix - s / 2, iy - s / 2, s, s, s * 0.24); g.stroke();
    if (this.logo) g.drawImage(this.logo, ix - s * 0.36, iy - s * 0.36, s * 0.72, s * 0.72);
    g.fillStyle = "#ffffff"; g.font = `800 28px ${this.fonts.brand}`; g.fillText("BlunderRep", ix, iy + isz / 2 + 32);
    // the tap: a ring of light
    const u = t - tap;
    if (u > -0.02 && u < 0.5) { g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - u / 0.5)})`; g.lineWidth = 6; g.beginPath(); g.arc(ix, iy, 30 + u * 260, 0, Math.PI * 2); g.stroke(); }
    // the app opens out of its icon
    const k = ramp(t, tap + 0.1, tap + 0.45);
    if (k > 0) {
      const x0 = ix - isz / 2, y0 = iy - isz / 2, x = x0 * (1 - k), y = y0 * (1 - k), w = isz + (W - isz) * k, h = isz + (H - isz) * k;
      g.fillStyle = brand.colors.bg; round(x, y, w, h, 30 * (1 - k) + 6); g.fill();
      const a = ramp(t, tap + 0.3, tap + 0.6);
      g.globalAlpha = a;
      const L = 210 + 30 * a;
      if (this.logo) g.drawImage(this.logo, W / 2 - L / 2, H * 0.42 - L / 2, L, L);
      g.font = `900 64px ${this.fonts.brand}`; g.textAlign = "center";
      const wl = g.measureText("Blunder").width, wr = g.measureText("Rep").width, x1 = W / 2 - (wl + wr) / 2;
      g.textAlign = "left"; g.fillStyle = "#f8fafc"; g.fillText("Blunder", x1, H * 0.6); g.fillStyle = brand.colors.accent; g.fillText("Rep", x1 + wl, H * 0.6);
      g.globalAlpha = 1;
    }
  }
}
