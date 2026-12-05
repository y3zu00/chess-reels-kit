// A duel's opponent: a MakeHuman person (CC0, made by scripts/make-opponent.py) sitting across the desk.
// He's posed in code, as a pure function of time like everything else: arms on the desk (two-bone IK), breathing,
// looking at you during the hook, at the board while you play, and slumping with a hand to his head at the end.
import * as THREE from "three";
import { clamp, ramp, smooth } from "./anim";

/** metres to squares (a square is about 5.4 cm), and where he sits: hips this far below the desk's top, this far behind the board's centre */
const SCALE = 18.5, SEAT = { hips: 5.2, back: 13.2 };

type Bones = Record<string, THREE.Bone>;
const STRANDS = /short0|long0|bob0|ponytail|braid|afro|brow|lash/i;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const wpos = (o: THREE.Object3D) => o.getWorldPosition(v());

/** turn a bone about an axis given in world space */
function turn(b: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  if (!angle) return;
  b.updateWorldMatrix(true, false);
  const pq = b.parent!.getWorldQuaternion(new THREE.Quaternion()), qw = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  b.quaternion.premultiply(pq.clone().invert().multiply(qw).multiply(pq));
  b.updateWorldMatrix(false, true);
}
/** turn a bone so the direction from it to `tip` points along `dir` (world space); k blends from no turn to all of it */
function aim(b: THREE.Object3D, tip: THREE.Object3D, dir: THREE.Vector3, k = 1) {
  b.updateWorldMatrix(true, true);
  const now = wpos(tip).sub(wpos(b)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(now, dir.clone().normalize());
  if (k < 1) q.slerp(new THREE.Quaternion(), 1 - k);
  const pq = b.parent!.getWorldQuaternion(new THREE.Quaternion());
  b.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
  b.updateWorldMatrix(false, true);
}

export class Opponent {
  private rest = new Map<THREE.Bone, THREE.Quaternion>();
  private forward: THREE.Vector3; // the way he faces: towards you
  private right: THREE.Vector3; // his right hand side

  private constructor(readonly root: THREE.Object3D, private b: Bones, near: number, private desk: number, private times: { hookEnd: number; reactAt: number; seed: number }) {
    root.traverse((o) => { if ((o as THREE.Bone).isBone) this.rest.set(o as THREE.Bone, (o as THREE.Bone).quaternion.clone()); });
    this.forward = v(0, 0, near);
    this.right = v(-near, 0, 0);
  }

  static async load(gltf: { loadAsync: (u: string) => Promise<{ scene: THREE.Object3D }> }, file: string, near: number, desk: number, times: { hookEnd: number; reactAt: number; seed: number }) {
    const g = await gltf.loadAsync(file), root = g.scene, b: Bones = {};
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) b[o.name] = o as THREE.Bone;
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      for (const mat of [m.material].flat() as THREE.MeshStandardMaterial[]) {
        // MakeHuman exports everything as blended. Skin, clothes and eyes are solid; hair, brows and lashes are strands with
        // soft edges: hashed alpha, which our many-sample average turns into smooth, correctly sorted transparency
        const strands = STRANDS.test(mat.name), eyes = /high-poly|low-poly/i.test(mat.name); // eyes: a clear outer layer over the iris
        mat.transparent = false; mat.depthWrite = true; mat.alphaTest = 0;
        mat.alphaHash = strands || eyes; mat.side = strands ? THREE.DoubleSide : THREE.FrontSide;
        mat.envMapIntensity = eyes ? 1.2 : 0.55;
        mat.roughness = eyes ? 0.12 : strands ? 0.6 : Math.max(mat.roughness, 0.55);
      }
    });
    root.scale.setScalar(SCALE);
    root.rotation.y = near < 0 ? Math.PI : 0; // MakeHuman faces +z: towards White's side of the board
    root.updateWorldMatrix(true, true);
    const hips = wpos(b.pelvis);
    root.position.set(0, desk - SEAT.hips - hips.y, -near * SEAT.back);
    root.updateWorldMatrix(true, true);
    return new Opponent(root, b, near, desk, times);
  }

  /** two-bone IK: put the wrist on `wrist`, the elbow bending towards `pole` */
  private arm(side: "l" | "r", wrist: THREE.Vector3, pole: THREE.Vector3, k = 1, fingers?: THREE.Vector3) {
    const up = this.b[`upperarm_${side}`], low = this.b[`lowerarm_${side}`], hand = this.b[`hand_${side}`], fin = this.b[`middle_01_${side}`];
    up.updateWorldMatrix(true, true);
    const S = wpos(up), L1 = wpos(low).distanceTo(S), L2 = wpos(hand).distanceTo(wpos(low));
    const to = wrist.clone().sub(S), d = clamp(to.length(), Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.999), dir = to.normalize();
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const p = pole.clone().sub(S); p.sub(dir.clone().multiplyScalar(p.dot(dir))).normalize();
    const E = S.clone().add(dir.clone().multiplyScalar(a)).add(p.multiplyScalar(h));
    aim(up, low, E.clone().sub(S), k);
    aim(low, hand, wrist.clone().sub(wpos(low)), k);
    aim(hand, fin, fingers ?? this.forward.clone().multiplyScalar(0.8).add(v(0, -0.6, 0)), k); // by default hand flat-ish, fingers towards the board
  }

  private look(target: THREE.Vector3, k: number) {
    for (const [bone, share] of [[this.b.neck_01, 0.4], [this.b.head, 1]] as const) {
      bone.updateWorldMatrix(true, true);
      const from = wpos(bone), q = bone.getWorldQuaternion(new THREE.Quaternion());
      const now = this.restForward(bone, q), want = target.clone().sub(from).normalize();
      const turnQ = new THREE.Quaternion().setFromUnitVectors(now, want).slerp(new THREE.Quaternion(), 1 - k * share * 0.6);
      const pq = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
      bone.quaternion.premultiply(pq.clone().invert().multiply(turnQ).multiply(pq));
    }
  }
  /** where a bone's "face" points now: his forward in the rest pose, carried by the bone's turn since then */
  private restQ = new Map<THREE.Object3D, THREE.Quaternion>();
  private restForward(bone: THREE.Object3D, q: THREE.Quaternion) {
    let q0 = this.restQ.get(bone);
    if (!q0) { q0 = q.clone(); this.restQ.set(bone, q0); }
    return this.forward.clone().applyQuaternion(q.clone().multiply(q0.clone().invert()));
  }

  pose(t: number, camera: THREE.Vector3, board: THREE.Vector3) {
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    this.root.updateWorldMatrix(true, true);
    if (!this.restQ.size) for (const bone of [this.b.neck_01, this.b.head]) this.restQ.set(bone, bone.getWorldQuaternion(new THREE.Quaternion()));
    const { hookEnd, reactAt, seed } = this.times, b = this.b, R = this.right, F = this.forward;
    const react = ramp(t, reactAt, reactAt + 0.9), hook = 1 - ramp(t, hookEnd - 0.6, hookEnd + 0.4);
    const breath = Math.sin((t + seed) * 1.75), sway = Math.sin((t + seed) * 0.61) * 0.5 + Math.sin((t + seed) * 1.37) * 0.25;

    // the body: leaning in over the board, back a little and smug during the hook, slumped at the end
    const lean = 0.2 - 0.07 * hook + 0.22 * react + 0.012 * breath;
    turn(b.spine_01, R, -lean * 0.35); turn(b.spine_02, R, -lean * 0.35); turn(b.spine_03, R, -lean * 0.3);
    turn(b.spine_02, F, 0.02 * sway);
    turn(b.clavicle_l, F, -0.03 * breath); turn(b.clavicle_r, F, 0.03 * breath);

    // the arms: forearms on the desk either side of his end of the board; at the end, his right hand comes up to his forehead
    const top = this.desk + 0.55, rowZ = -F.z * 9;
    const at = (side: number, x: number, y: number, z: number) => R.clone().multiplyScalar(side * x).add(v(0, y, z)); // side: +1 his right, -1 his left
    this.arm("l", at(-1, 5.2, top, rowZ + F.z * 0.3), at(-1, 10, top - 6, rowZ - F.z * 4));
    this.arm("r", at(1, 5.2, top, rowZ + F.z * 0.3), at(1, 10, top - 6, rowZ - F.z * 4));
    if (react > 0) { // head in his hands: elbows on the desk, hands at his temples
      const head = wpos(b.head);
      for (const [side, s] of [["l", -1], ["r", 1]] as const) {
        const temple = head.clone().add(R.clone().multiplyScalar(s * 1.55)).add(F.clone().multiplyScalar(0.9)).add(v(0, 0.2, 0));
        this.arm(side, temple, head.clone().add(R.clone().multiplyScalar(s * 5)).add(v(0, -9, 0)).add(F.clone().multiplyScalar(3)), smooth(react), v(0, 1, 0));
      }
    }

    // the eyes: you during the hook, the board while you play, down and away at the end
    const atBoard = board.clone().add(v(Math.sin((t + seed) * 0.4) * 1.2, 0, 0));
    const target = camera.clone().lerp(atBoard, 1 - hook);
    const down = wpos(b.head).add(F.clone().multiplyScalar(8)).add(R.clone().multiplyScalar(Math.sin(t * 2.4) * 1.6 * react)).add(v(0, -5, 0)); // shaking his head, looking down
    this.look(target.lerp(down, react), 1);
  }
}
