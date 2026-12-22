// A player: a MakeHuman person (CC0), cel-shaded (flat light bands, an ink outline, a rim of light), bent into poses by
// code: two-bone IK for arms and legs, a bending spine, a head that looks at things, fingers that close on what they hold.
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
  /** the rim of light on the edges: cool, soft */
  readonly rim = { value: new THREE.Color("#a9c2ff") };
  readonly rimK = { value: 0.35 };
  readonly k: number;

  private constructor(readonly info: Info, readonly root: THREE.Object3D, private b: Record<string, THREE.Bone>) {
    root.traverse((o) => { if ((o as THREE.Bone).isBone) this.rest.set(o as THREE.Bone, (o as THREE.Bone).quaternion.clone()); });
    this.pelvisRest = b.pelvis.position.clone();
    this.k = info.dims.head[1] / 1.623;
  }

  static async load(loader: { loadAsync: (u: string) => Promise<{ scene: THREE.Object3D }> }, url: string, info: Info) {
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
          sh.uniforms.rimCol = f.rim; sh.uniforms.rimK = f.rimK;
          sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 rimCol; uniform float rimK;")
            .replace("#include <opaque_fragment>", `{ float fr = 1. - saturate(dot(normal, normalize(vViewPosition)));
              outgoingLight += rimCol * rimK * smoothstep(.55, .85, fr); }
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
  apply(p: Pose, place: { pos: V3; yaw: number }, look: V3,
    reachW: { l: { at: V3; w: number; g?: number } | null; r: { at: V3; w: number; g?: number } | null } = { l: null, r: null }, relax = 0) {
    const { b, k } = this;
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    b.pelvis.position.copy(this.pelvisRest);
    this.root.position.set(place.pos[0], place.pos[1], place.pos[2]);
    this.root.rotation.set(0, place.yaw, 0);
    this.root.updateWorldMatrix(true, true);
    const F = v(Math.sin(place.yaw), 0, Math.cos(place.yaw)), R = v(-Math.cos(place.yaw), 0, Math.sin(place.yaw)), U = v(0, 1, 0);
    const local = (a: V3, s = k) => R.clone().multiplyScalar(a[0] * s).add(U.clone().multiplyScalar(a[1] * s)).add(F.clone().multiplyScalar(a[2] * s));
    const ground = v(place.pos[0], place.pos[1], place.pos[2]);

    // where the head points before any bending: its forward is the body's
    const headRest = b.head.getWorldQuaternion(new THREE.Quaternion());

    // hips down, then the spine
    const hipW = wpos(b.pelvis).add(U.clone().multiplyScalar(-p.drop * k));
    b.pelvis.position.copy(b.pelvis.parent!.worldToLocal(hipW));
    b.pelvis.updateWorldMatrix(false, true);
    for (const [bone, share] of [[b.spine_01, 0.3], [b.spine_02, 0.36], [b.spine_03, 0.34]] as const) {
      turn(bone, R, -p.lean * share); turn(bone, F, p.side * share); turn(bone, U, p.twist * share);
    }

    // legs: feet planted
    for (const [side, foot, s] of [["l", p.footL, -1], ["r", p.footR, 1]] as const) {
      const target = ground.clone().add(local(foot)).add(U.clone().multiplyScalar(0.075 * k));
      const pole = wpos(this.b[`calf_${side}`]).add(F.clone().multiplyScalar(1.2)).add(R.clone().multiplyScalar(s * 0.25));
      this.limb(`thigh_${side}`, `calf_${side}`, `foot_${side}`, target, pole);
      const toe = F.clone().add(R.clone().multiplyScalar(s * 0.18)).add(U.clone().multiplyScalar(-0.3));
      aim(this.b[`foot_${side}`], this.b[`ball_${side}`], toe);
    }

    // arms: hands placed around the chest, or sent to what they reach for
    const sL = wpos(b.upperarm_l), sR = wpos(b.upperarm_r), C = sL.clone().add(sR).multiplyScalar(0.5);
    for (const [side, hand, elbow, sh] of [["l", p.handL, p.elbowL, sL], ["r", p.handR, p.elbowR, sR]] as const) {
      const target = C.clone().add(local(hand));
      const pole = sh.clone().add(local(elbow, 1));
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
