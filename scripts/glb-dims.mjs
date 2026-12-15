// Where a MakeHuman person's joints are at rest (metres, standing on y=0, facing +z): read straight from the .glb's nodes.
import * as THREE from "three";
import { readFileSync } from "node:fs";

export function dims(file) {
  const b = readFileSync(file), len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len).toString());
  const parent = new Map();
  j.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parent.set(c, i)));
  const local = (n) => new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1])));
  const world = (i) => { let m = local(j.nodes[i]); for (let p = parent.get(i); p !== undefined; p = parent.get(p)) m = local(j.nodes[p]).multiply(m); return m; };
  const at = (name) => { const i = j.nodes.findIndex((n) => n.name === name); return new THREE.Vector3().setFromMatrixPosition(world(i)).toArray().map((x) => Math.round(x * 1000) / 1000); };
  return { head: at("head"), neck: at("neck_01"), chest: at("spine_03"), pelvis: at("pelvis"), shoulderL: at("upperarm_l"), shoulderR: at("upperarm_r"), handL: at("hand_l"), footL: at("foot_l") };
}
