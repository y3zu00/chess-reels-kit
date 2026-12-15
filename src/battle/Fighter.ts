// A fighter: a MakeHuman person (CC0) drawn like a cel-shaded anime character (flat light bands, an ink outline, a rim of
// light), bent into poses by code: two-bone IK for arms and legs, a bending spine, a head that looks at things.
import * as THREE from "three";
import { clamp } from "../anim";
import type { Pose, V3 } from "./direct";
import type { Fighter as Info } from "./types";

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const V = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
const wpos = (o: THREE.Object3D) => o.getWorldPosition(v());
const STRANDS = /short0|long0|bob0|ponytail|braid|afro|brow|lash/i;

function turn(b: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  if (!angle) return;
  b.updateWorldMatrix(true, false);
  const pq = b.parent!.getWorldQuaternion(new THREE.Quaternion()), qw = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  b.quaternion.premultiply(pq.clone().invert().multiply(qw).multiply(pq));
  b.updateWorldMatrix(false, true);
}
function aim(b: THREE.Object3D, tip: THREE.Object3D, dir: THREE.Vector3, k = 1) {
  b.updateWorldMatrix(true, true);
  const now = wpos(tip).sub(wpos(b)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(now, dir.clone().normalize());
  if (k < 1) q.slerp(new THREE.Quaternion(), 1 - k);
  const pq = b.parent!.getWorldQuaternion(new THREE.Quaternion());
  b.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
  b.updateWorldMatrix(false, true);
}

/** three light bands: shadow, mid, lit */
function bands() {
  const d = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

export class FighterRig {
  private rest = new Map<THREE.Bone, THREE.Quaternion>();
  private pelvisRest: THREE.Vector3;
  readonly rim = { value: new THREE.Color("#9fb7ff") };
  readonly rimK = { value: 0.55 };
  readonly auraCol = { value: new THREE.Color("#ffffff") };
  readonly auraK = { value: 0 };
  private glow: THREE.Sprite[] = [];
  private cane?: THREE.Mesh;
  private lens?: THREE.MeshBasicMaterial;
  readonly k: number;

  private constructor(readonly info: Info, readonly root: THREE.Object3D, private b: Record<string, THREE.Bone>) {
    root.traverse((o) => { if ((o as THREE.Bone).isBone) this.rest.set(o as THREE.Bone, (o as THREE.Bone).quaternion.clone()); });
    this.pelvisRest = b.pelvis.position.clone();
    this.k = info.dims.head[1] / 1.623;
  }

  static async load(loader: { loadAsync: (u: string) => Promise<{ scene: THREE.Object3D }> }, url: string, info: Info, glowTex: THREE.Texture) {
    const g = await loader.loadAsync(url), root = g.scene, b: Record<string, THREE.Bone> = {};
    const grad = bands();
    const meshes: THREE.SkinnedMesh[] = [];
    root.traverse((o) => { if ((o as THREE.Bone).isBone) b[o.name] = o as THREE.Bone; if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    const f = new FighterRig(info, root, b);
    for (const m of meshes) {
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      const src = m.material as THREE.MeshStandardMaterial, name = src.name;
      const strands = STRANDS.test(name), eyes = /high-poly|low-poly/i.test(name);
      const mat = new THREE.MeshToonMaterial({ map: src.map, color: src.color, gradientMap: grad, alphaTest: strands || eyes ? 0.5 : 0, side: strands ? THREE.DoubleSide : THREE.FrontSide });
      if (src.map) src.map.colorSpace = THREE.SRGBColorSpace;
      if (!eyes) {
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.rimCol = f.rim; sh.uniforms.rimK = f.rimK; sh.uniforms.auraCol = f.auraCol; sh.uniforms.auraK = f.auraK;
          sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 rimCol, auraCol; uniform float rimK, auraK;")
            .replace("#include <opaque_fragment>", `{ float fr = 1. - saturate(dot(normal, normalize(vViewPosition)));
              outgoingLight += rimCol * rimK * smoothstep(.55, .85, fr) + auraCol * auraK * pow(fr, 3.4) * 0.75; }
#include <opaque_fragment>`);
        };
        mat.customProgramCacheKey = () => `fighter-${strands}`;
      }
      m.material = mat;
      // an ink outline: a copy of the mesh, pushed out along its normals and drawn inside out (it bends with the rig)
      if (!strands && !eyes) {
        const ink = new THREE.MeshBasicMaterial({ color: "#07080c", side: THREE.BackSide });
        ink.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = vec3(position) + normal * 0.0042;"); };
        ink.customProgramCacheKey = () => "fighter-ink";
        const o = new THREE.SkinnedMesh(m.geometry, ink); o.frustumCulled = false; o.castShadow = false;
        o.bind(m.skeleton, m.bindMatrix);
        m.parent!.add(o);
        // the aura: a second, bigger shell that glows at its edges
        const auraMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
          uniforms: { col: f.auraCol, k: f.auraK, time: { value: 0 } },
          vertexShader: `#include <common>
            #include <skinning_pars_vertex>
            varying vec3 vN; varying vec3 vV; varying float vY;
            void main(){
              #include <skinbase_vertex>
              #include <beginnormal_vertex>
              #include <skinnormal_vertex>
              vec3 transformed = vec3(position) + normal * 0.022;
              #include <skinning_vertex>
              vec4 mv = modelViewMatrix * vec4(transformed, 1.);
              vN = normalize(normalMatrix * objectNormal); vV = -mv.xyz; vY = transformed.y;
              gl_Position = projectionMatrix * mv; }`,
          fragmentShader: `uniform vec3 col; uniform float k; varying vec3 vN; varying vec3 vV; varying float vY;
            void main(){ float fr = pow(1. - abs(dot(normalize(vN), normalize(vV))), 3.2); float a = fr * k * 0.85; if (a < .004) discard; gl_FragColor = vec4(col * a, a); }`,
        });
        const shell = new THREE.SkinnedMesh(m.geometry, auraMat); shell.frustumCulled = false; shell.castShadow = false; shell.renderOrder = 5;
        shell.bind(m.skeleton, m.bindMatrix);
        m.parent!.add(shell);
      }
    }
    root.updateWorldMatrix(true, true);
    // shoes (the CC0 people come barefoot): a dark shoe on each foot, carried by the foot bone
    const shoeMat = new THREE.MeshToonMaterial({ color: info.side === "w" ? "#2a1c16" : "#111216", gradientMap: grad });
    const shoeInk = new THREE.MeshBasicMaterial({ color: "#07080c", side: THREE.BackSide });
    for (const side of ["l", "r"]) {
      const foot = b[`foot_${side}`], ball = b[`ball_${side}`], A = wpos(foot), Bp = wpos(ball);
      const dir = Bp.clone().sub(A).setY(0).normalize(), len = A.clone().setY(0).distanceTo(Bp.clone().setY(0)) + 0.13;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095 * f.k + 0.01, 0.085, len), shoeMat);
      shoe.position.copy(A).add(dir.clone().multiplyScalar(len / 2 - 0.07)).setY(0.042);
      shoe.lookAt(shoe.position.clone().add(dir));
      shoe.castShadow = true;
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.052 * f.k + 0.005, 12, 8), shoeMat);
      toe.scale.set(1, 0.8, 1.1); toe.position.set(0, -0.002, len / 2 - 0.03); shoe.add(toe);
      const ink = new THREE.Mesh(shoe.geometry, shoeInk); ink.scale.setScalar(1.07); shoe.add(ink);
      root.add(shoe); shoe.updateWorldMatrix(true, false); foot.attach(shoe);
    }
    // the eyes: where they are, in the head bone's space
    const eyeMesh = meshes.find((m) => /high-poly|low-poly/i.test((m.material as THREE.Material).name ?? "") || /high-poly/.test(m.name));
    const head = b.head, inv = head.matrixWorld.clone().invert();
    let eyeL = v(0.032, info.dims.head[1] + 0.06, info.dims.head[2] + 0.085), eyeR = v(-0.032, eyeL.y, eyeL.z);
    if (eyeMesh) {
      const pos = eyeMesh.geometry.getAttribute("position"), l = v(), r = v(); let nl = 0, nr = 0;
      for (let i = 0; i < pos.count; i++) { const p = v(pos.getX(i), pos.getY(i), pos.getZ(i)); if (p.x > 0) { l.add(p); nl++; } else { r.add(p); nr++; } }
      if (nl && nr) { eyeL = l.divideScalar(nl); eyeR = r.divideScalar(nr); }
    }
    const eL = eyeL.clone().applyMatrix4(inv), eR = eyeR.clone().applyMatrix4(inv);
    // glowing eyes (used when her power comes)
    for (const e of [eL, eR]) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(info.color).multiplyScalar(3), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, transparent: true }));
      s.position.copy(e).add(v(0, 0, 0.004)); s.scale.setScalar(0.05); s.renderOrder = 20; s.visible = false;
      head.add(s); f.glow.push(s);
    }
    if (info.props.includes("glasses")) {
      const gold = new THREE.MeshStandardMaterial({ color: "#d8b46a", metalness: 1, roughness: 0.28 });
      const glasses = new THREE.Group(), mid = eL.clone().add(eR).multiplyScalar(0.5), w = eL.distanceTo(eR);
      for (const e of [eL, eR]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0022, 8, 28), gold);
        ring.position.copy(e).add(v(0, 0, 0.016)); ring.scale.set(1.08, 0.86, 1); glasses.add(ring);
      }
      f.lens = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      for (const e of [eL, eR]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.0185, 24), f.lens); l.position.copy(e).add(v(0, 0, 0.0165)); l.scale.set(1.08, 0.86, 1); glasses.add(l); }
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, Math.max(0.005, w - 0.04), 6), gold);
      bridge.rotation.z = Math.PI / 2; bridge.position.copy(mid).add(v(0, 0.004, 0.018)); glasses.add(bridge);
      for (const [e, s] of [[eL, 1], [eR, -1]] as const) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.0025, 0.1), gold);
        arm.position.copy(e).add(v(s * 0.021, 0.004, -0.032)); glasses.add(arm);
      }
      head.add(glasses);
    }
    if (info.props.includes("cane")) {
      const L = 0.88 * f.k;
      f.cane = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, L, 10), new THREE.MeshToonMaterial({ color: "#3a2416", gradientMap: grad }));
      f.cane.castShadow = true;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.013, 8, 16, Math.PI), f.cane.material);
      handle.position.set(0.045, L / 2, 0); f.cane.add(handle);
      root.add(f.cane);
    }
    return f;
  }

  /** two-bone IK: put `end` at `target`, the middle joint bending towards `pole` */
  private limb(a: string, m: string, e: string, target: THREE.Vector3, pole: THREE.Vector3, k = 1) {
    const A = this.b[a], M = this.b[m], E = this.b[e];
    A.updateWorldMatrix(true, true);
    const S = wpos(A), L1 = wpos(M).distanceTo(S), L2 = wpos(E).distanceTo(wpos(M));
    const to = target.clone().sub(S), d = clamp(to.length(), Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.999), dir = to.normalize();
    const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    const p = pole.clone().sub(S); p.sub(dir.clone().multiplyScalar(p.dot(dir))).normalize();
    const J = S.clone().add(dir.clone().multiplyScalar(x)).add(p.multiplyScalar(h));
    aim(A, M, J.clone().sub(S), k);
    aim(M, E, target.clone().sub(wpos(M)), k);
  }

  /** `reachW`: hands sent to points in the world (a piece, the clock, a pen on paper, a phone), each with a weight and how
   *  closed the fingers are (`g`); `relax`: how curled the fingers of a hand that holds nothing are (0 = the model's own) */
  apply(p: Pose, place: { pos: V3; yaw: number }, look: V3, cast: { at: V3; w: number } | null, t: number, aura: number, eyes: number, glint: number,
    reachW: { l: { at: V3; w: number; g?: number } | null; r: { at: V3; w: number; g?: number } | null } = { l: null, r: null }, relax = 0) {
    const { b, k } = this;
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    b.pelvis.position.copy(this.pelvisRest);
    this.root.position.set(place.pos[0], place.pos[1] + p.float, place.pos[2]);
    this.root.rotation.set(0, place.yaw, 0);
    this.root.updateWorldMatrix(true, true);
    const F = v(Math.sin(place.yaw), 0, Math.cos(place.yaw)), R = v(-Math.cos(place.yaw), 0, Math.sin(place.yaw)), U = v(0, 1, 0);
    const local = (a: V3, s = k) => R.clone().multiplyScalar(a[0] * s).add(U.clone().multiplyScalar(a[1] * s)).add(F.clone().multiplyScalar(a[2] * s));
    const ground = v(place.pos[0], place.pos[1] + p.float, place.pos[2]);

    // where the head points before any bending: its forward is the body's
    const headRest = b.head.getWorldQuaternion(new THREE.Quaternion());

    // hips down (and a laugh's bounce), then the spine
    const bounce = p.bounce * 0.018 * Math.abs(Math.sin(t * 13));
    const hipW = wpos(b.pelvis).add(U.clone().multiplyScalar(-p.drop * k + bounce));
    b.pelvis.position.copy(b.pelvis.parent!.worldToLocal(hipW));
    b.pelvis.updateWorldMatrix(false, true);
    if (p.kneel) turn(b.pelvis, R, -0.15 * p.kneel);
    for (const [bone, share] of [[b.spine_01, 0.3], [b.spine_02, 0.36], [b.spine_03, 0.34]] as const) {
      turn(bone, R, -p.lean * share); turn(bone, F, p.side * share); turn(bone, U, p.twist * share);
    }

    // legs: feet planted (or a knee down)
    for (const [side, foot, s] of [["l", p.footL, -1], ["r", p.footR, 1]] as const) {
      const kneeDown = side === "r" ? p.kneel : 0;
      const target = ground.clone().add(local(foot)).add(U.clone().multiplyScalar(0.075 * k + kneeDown * 0.04));
      const pole = wpos(this.b[`calf_${side}`]).add(F.clone().multiplyScalar(1.2)).add(R.clone().multiplyScalar(s * 0.25)).add(U.clone().multiplyScalar(-kneeDown * 0.6));
      this.limb(`thigh_${side}`, `calf_${side}`, `foot_${side}`, target, pole);
      const toe = kneeDown > 0.5 ? U.clone().multiplyScalar(-1).add(F.clone().multiplyScalar(-0.3)) : F.clone().add(R.clone().multiplyScalar(s * 0.18)).add(U.clone().multiplyScalar(-0.3));
      aim(this.b[`foot_${side}`], this.b[`ball_${side}`], toe);
    }

    // arms: hands placed around the chest; a cast reaches out towards the piece it moves
    const sL = wpos(b.upperarm_l), sR = wpos(b.upperarm_r), C = sL.clone().add(sR).multiplyScalar(0.5);
    const reach = wpos(b.lowerarm_r).distanceTo(sR) + wpos(b.hand_r).distanceTo(wpos(b.lowerarm_r));
    for (const [side, hand, elbow, sh] of [["l", p.handL, p.elbowL, sL], ["r", p.handR, p.elbowR, sR]] as const) {
      let target = C.clone().add(local(hand));
      let pole = sh.clone().add(local(elbow, 1));
      if (cast && side === "r" && cast.w > 0) {
        const dir = V(cast.at).sub(sh).normalize();
        target.lerp(sh.clone().add(dir.multiplyScalar(reach * 0.96)), cast.w);
        pole.lerp(sh.clone().add(R.clone().multiplyScalar(1)).add(U.clone().multiplyScalar(-1)), cast.w);
      }
      const want = side === "l" ? reachW.l : reachW.r;
      if (want && want.w > 0) {
        // the elbow drops and opens out to its own side
        target.lerp(V(want.at), want.w);
        pole.lerp(sh.clone().add(R.clone().multiplyScalar(side === "l" ? -0.9 : 0.9)).add(U.clone().multiplyScalar(-1)).add(F.clone().multiplyScalar(-0.25)), want.w);
      }
      this.limb(`upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, target, pole);
      const fore = wpos(this.b[`hand_${side}`]).sub(wpos(this.b[`lowerarm_${side}`])).normalize();
      aim(this.b[`hand_${side}`], this.b[`middle_01_${side}`], fore.add(U.clone().multiplyScalar(-0.15)));
      this.curl(side, (side === "l" ? reachW.l : reachW.r)?.g ?? relax);
    }

    // the head: towards what it watches, then the pose's own tilt
    if (p.look > 0) {
      for (const [bone, share] of [[b.neck_01, 0.4], [b.head, 1]] as const) {
        bone.updateWorldMatrix(true, true);
        const from = wpos(bone), q = bone.getWorldQuaternion(new THREE.Quaternion());
        const now = F.clone().applyQuaternion(q.clone().multiply(headRest.clone().invert())), want = V(look).sub(from).normalize();
        const tq = new THREE.Quaternion().setFromUnitVectors(now, want).slerp(new THREE.Quaternion(), 1 - p.look * share * 0.6);
        const pq = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
        bone.quaternion.premultiply(pq.clone().invert().multiply(tq).multiply(pq));
      }
    }
    turn(b.head, R, -p.pitch); turn(b.head, U, p.yaw); turn(b.head, F, p.roll);
    this.root.updateWorldMatrix(true, true);

    // looks
    const col = new THREE.Color(this.info.color);
    this.auraCol.value.copy(col); this.auraK.value = aura;
    this.rim.value.set("#a9c2ff").lerp(col, clamp(aura * 1.4)); this.rimK.value = 0.35 + aura * 0.5;
    for (const g of this.glow) { g.visible = eyes > 0.01; g.material.opacity = 0.85 * eyes; g.scale.setScalar(0.013 + 0.008 * eyes + 0.002 * Math.sin(t * 20)); }
    if (this.lens) this.lens.opacity = glint;
    if (this.cane) {
      const hand = wpos(b.hand_r).add(wpos(b.middle_01_r)).multiplyScalar(0.5);
      const len = 0.88 * k, dir = U.clone().multiplyScalar(-1).add(F.clone().multiplyScalar(0.12)).normalize();
      const mid = hand.clone().add(dir.clone().multiplyScalar(len / 2 - 0.05));
      this.root.worldToLocal(mid);
      this.cane.position.copy(mid);
      const qWorld = new THREE.Quaternion().setFromUnitVectors(v(0, -1, 0), dir), rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
      this.cane.quaternion.copy(rootQ.invert().multiply(qWorld));
          }
  }

  /** close a hand's fingers towards its palm: 0 = as modelled, 1 = a fist */
  private curl(side: "l" | "r", c: number) {
    if (c <= 0.01) return;
    const b = this.b, H = wpos(b[`hand_${side}`]), M = wpos(b[`middle_01_${side}`]);
    const along = M.clone().sub(H).normalize(), across = wpos(b[`index_01_${side}`]).sub(wpos(b[`pinky_01_${side}`])).normalize();
    // the palm's side: where the thumb and the fingertips already lean
    const n = new THREE.Vector3().crossVectors(along, across).normalize();
    const lean = wpos(b[`thumb_03_${side}`]).sub(H).dot(n) + wpos(b[`middle_03_${side}`]).sub(M).dot(n);
    if (lean < 0) n.negate();
    for (const [f, k] of [["index", 0.8], ["middle", 1], ["ring", 1.08], ["pinky", 1.15]] as const) {
      for (const [j, a] of [[1, 1.1], [2, 1.45], [3, 0.85]] as const) {
        const bone = b[`${f}_0${j}_${side}`], tip = j < 3 ? b[`${f}_0${j + 1}_${side}`] : null;
        if (!bone) continue;
        const d = tip ? wpos(tip).sub(wpos(bone)).normalize() : wpos(bone).sub(wpos(b[`${f}_0${j - 1}_${side}`])).normalize();
        turn(bone, new THREE.Vector3().crossVectors(d, n).normalize(), a * k * c);
      }
    }
    for (const [j, a] of [[2, 0.5], [3, 0.6]] as const) {
      const bone = b[`thumb_0${j}_${side}`], prev = b[`thumb_0${j - 1}_${side}`];
      if (!bone || !prev) continue;
      const d = wpos(bone).sub(wpos(prev)).normalize();
      turn(bone, new THREE.Vector3().crossVectors(d, n).normalize(), a * c);
    }
  }

  /** the head bone's world position (for effects that sit on the face) */
  headPos() { return wpos(this.b.head); }
  handPos(side: "l" | "r") { return wpos(this.b[`hand_${side}`]); }
  /** any bone's world position (index_02_r: where a pen sits in the fingers) */
  bonePos(name: string) { return wpos(this.b[name]); }
}
