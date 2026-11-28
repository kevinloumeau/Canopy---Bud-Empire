import * as THREE from 'three';

// Staff work motion: each rigged staff figure (Kevin's Meshy characters, Mixamo skeleton) plays its idle, and on top of
// it its arms, spine and head are posed for the job at its post. staffPose() says where the hands go and how the body
// leans, as a pure function of the role and the post's clock; poseStaff() reaches the hands there with two-bone IK.
// Stations use their own motion clock (station-motion.js's CYCLE), so the packer's hands come down with the press ram
// and the pickup clerk lifts a bag as the counter's bag lifts off. Wrist accents don't move the wrist contact point.
// Body frame (the model's own): +z forward, +y up, +x the figure's left. Hand targets are given from the shoulder in
// units of the arm's full reach, with x outward from that arm's side, so one pose fits every model.

import { CYCLE } from './station-motion.js';

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// A bump that rises and falls inside [from, to] of a 0..1 phase.
const bump = (p, from, to) => Math.sin(Math.PI * clamp01((p - from) / (to - from)));
const ramp = (p, a, b) => ease((p - a) / (b - a));
// An intentional approach, brief hold and recovery with no velocity jump at the boundaries.
const phrase = (p, a, b, c, d) => ramp(p, a, b) * (1 - ramp(p, c, d));
const deskFocusAt = p => phrase(p, .05, .27, .66, .90);
const blendPose = (a, b, t) => ({ lean: a.lean + (b.lean - a.lean) * t, yaw: a.yaw + (b.yaw - a.yaw) * t, pitch: a.pitch + (b.pitch - a.pitch) * t, left: mix(a.left, b.left, t), right: mix(a.right, b.right, t) });
// A hash in 0..1 for picking the next spot from a whole number.
const pick = (n, salt) => { const s = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453; return s - Math.floor(s); };

// Staff roles by post. Station i is seeds, grow, harvest, pack, (order desks are 'desk'), pickup.
export const STATION_ROLES = ['seeds', 'grow', 'harvest', 'pack', 'desk', 'pickup'];

// role, clock in seconds, act 0..1 (is the post serving someone now). Returns { lean, yaw, pitch, left, right }:
// lean forward and head turn (yaw, + to the figure's left) and nod (pitch, + down) in radians; each hand target is
// [out, up, forward] from its shoulder in reaches, or null to leave that arm to the idle.
export function staffPose(role, clock, act = 1) {
  const t = clock || 0;
  switch (role) {
    case 'seeds': {
      // Dibbing seeds into the tray: the right hand presses one cell after another along the row, the left steadies it.
      const beat = t * 1.3, cell = Math.floor(beat), p = beat - cell, dip = phrase(p, .22, .46, .53, .76);
      // Along the row and back (cells 0 1 2 3 4 3 2 1), a cell each beat.
      const row = c => { c %= 8; return -.25 + .125 * (c < 5 ? c : 8 - c); };
      const along = row(cell), next = row(cell + 1), x = along + (next - along) * ramp(p, .76, 1);
      const eyes = along + (next - along) * ramp(p, .66, .94);
      return { lean: .22, yaw: -eyes * .55, pitch: .34 + .12 * phrase(p, .14, .4, .57, .84), left: [.05, -.62, .5], right: [x, -.5 - .14 * dip, .62] };
    }
    case 'grow': {
      // Tending the plants: the right hand goes from plant to plant and works through the leaves; eyes follow it.
      const span = 3, n = Math.floor(t / span), p = (t - n * span) / span;
      const at = k => [-.2 + .45 * pick(k, 1), -.42 + .2 * pick(k, 2), .72 + .12 * pick(k, 3)];
      const hand = p < .3 ? mix(at(n - 1), at(n), ease(p / .3)) : at(n);
      const touch = phrase(p, .31, .43, .48, .62), turnLeaf = phrase(p, .61, .71, .76, .9);
      hand[0] += .045 * touch - .032 * turnLeaf;
      hand[1] += .026 * touch - .02 * turnLeaf;
      const eyes = mix(at(n - 1), at(n), ramp(p, 0, .22));
      return { lean: .12, yaw: -eyes[0] * .72, pitch: .15 - eyes[1] * .3 + .055 * touch, left: null, right: hand };
    }
    case 'harvest': {
      // Trimming at the board: the left hand holds the plant, the right snips round it, and every few seconds lays a
      // trimmed bud out on the tray at its side.
      const span = CYCLE[2] / 3, p = (t % span) / span, lay = phrase(p, .72, .84, .88, 1);
      const snip = phrase(p, .09, .20, .23, .37) + phrase(p, .38, .50, .53, .68);
      const round = .05 * phrase(p, .2, .39, .54, .72);
      const right = mix([-.02 + round, -.46 - .055 * snip, .5], [.32, -.62, .42], lay);
      return { lean: .3, yaw: -.25 * phrase(p, .66, .81, .89, 1), pitch: .36 + .12 * snip - .08 * lay, left: [-.08, -.5, .55], right };
    }
    case 'pack': {
      // The press stroke (as station-motion moves PressRam: .1 to .35 of the cycle) with both hands on its handle,
      // then pouches from the tray into the crate one after another, and back to the handle for the next batch.
      const p = (t / CYCLE[3]) % 1, press = bump(p, .1, .35);
      const handle = d => { const h = [.08, -.24 - .26 * d, .55]; return { lean: .1 + .18 * d, yaw: 0, pitch: .3, left: h, right: h.slice() }; };
      const fill = swing => ({ lean: .2, yaw: -.35 + .7 * swing, pitch: .4, left: [.08, -.55, .5], right: mix([.36, -.6, .42], [-.02, -.52, .62], swing) });
      if (p < .37) return handle(press);
      if (p < .45) return blendPose(handle(0), fill(0), ease((p - .37) / .08));
      if (p < .87) { const q = (p - .45) / .42 * 4, f = q - Math.floor(q); return fill(f < .5 ? ease(f / .5) : 1 - ease((f - .5) / .5)); }
      return blendPose(fill(0), handle(0), ease((p - .87) / .1));
    }
    case 'desk': {
      // Listen → check the screen and type → look back up. The gaze leads the fingers in and follows them out.
      const p = (t % CYCLE[4]) / CYCLE[4], type = act * phrase(p, .22, .31, .67, .79);
      const check = deskFocusAt(p), listen = act * (1 - check);
      const keyBeat = t * 6, tap = phase => phrase(phase % 1, 0, .24, .42, .92);
      return {
        lean: .1, yaw: .035 * check, pitch: .25 + .09 * check - .28 * listen,
        left: [.04, -.55 + .03 * type * tap(keyBeat * .5), .55],
        right: [.04, -.55 + .03 * type * tap(keyBeat * .5 + .5), .57],
      };
    }
    case 'pickup': case 'window': {
      // Handing over an order: down to the bag on the counter, lift it, hold it out to the customer, back. The counter's
      // own bags lift at .4 to .7 of the cycle (station-motion's handoff); the window clerk keeps the same beat.
      const p = (t / CYCLE[5]) % 1, k = act;
      const rest = [.12, -.62, .42], take = [.12, -.66, .55], out = [.08, -.22, .88];
      let right = rest;
      if (p < .4) right = mix(rest, take, ease((p - .25) / .15));
      else if (p < .7) right = mix(take, out, ease((p - .4) / .3));
      else if (p < .85) right = out;
      else right = mix(out, rest, ease((p - .85) / .15));
      right = mix(rest, right, k);
      return { lean: .12 + .08 * k * bump(p, .3, .9), yaw: 0, pitch: .3 - .25 * k * bump(p, .45, .9), left: [.12, -.62, .4], right };
    }
    case 'guard': {
      // On the door: hands clasped in front, standing tall, scanning the room and the door in slow looks with holds.
      const scan = Math.sin(t * .45) + .35 * Math.sin(t * 1.1);
      const idle = { lean: -.04, yaw: .55 * Math.max(-1, Math.min(1, scan * 1.2)), pitch: .05, left: [-.42, -.72, .32], right: [-.38, -.72, .36] };
      // act is how far through an ID check the door is (0 between guests). He faces the guest: takes the card across
      // the booth, brings it up and reads it, looks up at the face, hands it back, then waves them in.
      const p = clamp01(act), w = ease(p / .12) * ease((1 - p) / .1);
      if (w <= 0) return idle;
      const take = [.02, -.4, .78], read = [-.18, -.42, .5], clasp = idle.right;
      let right = take;
      if (p < .2) right = mix(clasp, take, ease(p / .2));
      else if (p < .3) right = mix(take, read, ease((p - .2) / .1));
      else if (p < .62) right = read;
      else if (p < .72) right = mix(read, take, ease((p - .62) / .1));
      else right = mix(take, clasp, ease((p - .72) / .14));
      const wave = bump(p, .58, .94), left = mix(idle.left, [.3, -.4, .55], wave);
      const pitch = .05 + .3 * bump(p, .22, .64) - .05 * bump(p, .6, .78);
      return blendPose(idle, { lean: 0, yaw: .25 * wave, pitch, left, right }, w);
    }
    case 'host': {
      // The lounge host: hands loosely together, looking over the roof, and now and then a welcoming open hand.
      const span = 9, p = (t % span) / span, wave = phrase(p, .6, .71, .76, .9);
      return {
        lean: 0, yaw: .32 * Math.sin(t * .35) + .3 * phrase(p, .53, .69, .78, .93), pitch: .05 - .13 * wave,
        left: [-.38, -.62, .42], right: mix([-.34, -.62, .45], [.45, -.32, .62], wave),
      };
    }
  }
  return null;
}

// GLTFLoader drops the colon from Mixamo's bone names (mixamorig:Hips loads as mixamorigHips).
const A = 'mixamorig';
const ARM = { left: [A + 'LeftArm', A + 'LeftForeArm', A + 'LeftHand'], right: [A + 'RightArm', A + 'RightForeArm', A + 'RightHand'] };
// How much of a pose's lean the spine takes (none) and of its nod the head; any more reads as a hunch from the
// camera's 30 degrees above. CHEST_UP lifts the chest a touch (radians back on the upper spine) so they stand tall.
export const UPRIGHT_LEAN = 0, UPRIGHT_NOD = .3, CHEST_UP = .06;
// The Meshy hands have no finger bones, so a straight, open hand reads as a stiff paddle with the fingers fanned out.
// A working hand instead hangs relaxed from the wrist: tipped a little toward the palm (never bent back), the palm
// turned in toward the body (HAND_TWIST, radians about the hand's length), the fingers drawn in together (the hand
// bone narrows across the fingers' spread and shortens a touch, which reads as a soft curl), and it breathes with a
// slow small sway so it is never frozen. Hand bone axes: y runs to the fingertips, x across the spread, z the palm.
export const HAND_CURL = .55, HAND_TWIST = .6, HAND_SWAY = .07, HAND_NARROW = .72, HAND_SHORT = .9;
const POSED = [A + 'Spine', A + 'Spine2', A + 'Neck', A + 'Head', ...ARM.left.slice(0, 2), ...ARM.right.slice(0, 2)];
const OVERLAY = [...POSED, ARM.left[2], ARM.right[2]];

// The bones one staff copy needs (null when its skeleton isn't the Mixamo one these poses are for).
export function bindStaff(body) {
  const bones = {};
  body.traverse(o => { if (o.isBone && o.name.startsWith(A)) bones[o.name.replace(':', '')] = o; });
  if (!POSED.every(n => bones[n]) || !bones[ARM.left[2]] || !bones[ARM.right[2]]) return null;
  return { body, bones, idle: POSED.map(() => new THREE.Quaternion()), targets: {}, weight: 0,
    workState: { id: null, role: null, clock: 0, act: 0, weight: 0, variation: 0 },
    base: OVERLAY.map(n => ({ bone: bones[n], quaternion: new THREE.Quaternion(), scale: new THREE.Vector3() })), baseSaved: false };
}

const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), scale = new THREE.Vector3();
const pq = new THREE.Quaternion(), bq = new THREE.Quaternion(), dq = new THREE.Quaternion(), aq = new THREE.Quaternion();
const sp = new THREE.Vector3(), ep = new THREE.Vector3(), hp = new THREE.Vector3(), tp = new THREE.Vector3();
const u = new THREE.Vector3(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
const ce = new THREE.Vector3(), cw = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

// The mixer may not write unchanged or absent channels. Restore last frame's clean animation values before it runs,
// including hand scale on unkeyed rigs. Snapshot once before any staff/carry overlay; never cache a posed transform.
export function restoreStaffBase(rig) {
  if (!rig?.baseSaved) return;
  for (const b of rig.base) { b.bone.quaternion.copy(b.quaternion); b.bone.scale.copy(b.scale); }
  rig.baseSaved = false;
}
export function captureStaffBase(rig) {
  if (!rig || rig.baseSaved) return;
  for (const b of rig.base) { b.quaternion.copy(b.bone.quaternion); b.scale.copy(b.bone.scale); }
  rig.baseSaved = true;
}

function characterVariation(id) {
  const text = String(id); let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  hash ^= hash >>> 16; hash = Math.imul(hash, 0x7feb352d); hash ^= hash >>> 15;
  return (hash >>> 0) / 2147483648 - 1;
}

// Advance only on simulation time. On a role change, finish releasing the old pose into idle before taking up
// the next role. A different occupant of a pooled model never inherits the previous person's work state.
export function advanceStaffWork(state, id, request, dt, still = false) {
  if (state.id !== id) {
    state.id = id; state.role = null; state.weight = 0; state.clock = 0; state.act = 0;
    state.variation = characterVariation(id);
  }
  const role = request?.role || null;
  if (still) {
    state.role = role; state.weight = role ? 1 : 0;
    state.clock = 6.3; state.act = role === 'desk' || role === 'guard' || role === 'window' ? 0 : 1;
  } else if (dt > 0) {
    if (state.role && state.role !== role) {
      state.weight = Math.max(0, state.weight - dt * 2.5);
      if (state.weight === 0) state.role = null;
    } else if (role) {
      if (!state.role) state.act = role === 'desk' ? 0 : (request.act ?? 1);
      state.role = role;
      state.clock = request.clock || 0;
      // The clerk takes a beat to react to the current customer. Do not filter the ID-check or bag-handoff phase.
      const act = clamp01(request.act ?? 1);
      state.act = role === 'desk' ? state.act + (act - state.act) * (1 - Math.exp(-dt * (act > state.act ? 8 : 5))) : act;
      state.weight = Math.min(1, state.weight + dt * 2);
    }
  }
  return state;
}

// Small, job-led accents. Variation changes emphasis, not the phase/position of a prop contact.
function emphasis(role, t, act) {
  switch (role) {
    case 'seeds': return phrase((t * 1.3) % 1, .12, .39, .55, .83);
    case 'grow': return phrase((t % 3) / 3, .12, .36, .70, .96);
    case 'harvest': return phrase((t % (CYCLE[2] / 3)) / (CYCLE[2] / 3), .64, .83, .9, 1);
    case 'pack': return bump((t / CYCLE[3]) % 1, .1, .35);
    case 'desk': return act * deskFocusAt((t / CYCLE[4]) % 1);
    case 'pickup': case 'window': return act * phrase((t / CYCLE[5]) % 1, .3, .55, .81, 1);
    case 'guard': return phrase(act, .09, .22, .62, .92);
    case 'host': return phrase((t / 9) % 1, .53, .69, .78, .93);
    default: return 0;
  }
}
// A bone's position and rotation in the body frame. Taking the body's world matrix back out cancels the map's
// non-uniform height scale on the holder, so these are rigid.
function inBody(bone, pos, quat) {
  bone.updateWorldMatrix(true, false);
  rel.multiplyMatrices(inv, bone.matrixWorld).decompose(pos || tp, quat || bq, scale);
}
// Turns a bone by `delta`, a rotation in the body frame.
function turn(bone, delta) {
  inBody(bone.parent, null, pq); inBody(bone, null, bq);
  bone.quaternion.copy(pq.invert().multiply(dq.copy(delta).multiply(bq)));
}
function turnAbout(bone, axis, angle) { if (angle) turn(bone, aq.setFromAxisAngle(axis, angle)); }
// Turns a bone so its child lies along `to` (body-frame direction), the smallest turn that does.
function aim(bone, child, to) {
  inBody(bone, a); inBody(child, b);
  turn(bone, dq.setFromUnitVectors(b.sub(a).normalize(), to));
}
// Two-bone reach: the hand to `target` (body frame), the elbow bent out to the side and back, as an arm hangs.
function reach(bones, names, side, target) {
  const upper = bones[names[0]], fore = bones[names[1]], hand = bones[names[2]];
  inBody(upper, sp); inBody(fore, ep); inBody(hand, hp);
  const la = ep.distanceTo(sp), lb = hp.distanceTo(ep), d = Math.max(.05 * (la + lb), Math.min((la + lb) * .995, tp.copy(target).distanceTo(sp)));
  u.copy(target).sub(sp).normalize();
  const cosA = Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d))), sinA = Math.sqrt(1 - cosA * cosA);
  v.set(side * .55, -.45, -.5); v.addScaledVector(u, -v.dot(u)).normalize();
  const elbow = a.copy(sp).addScaledVector(u, la * cosA).addScaledVector(v, la * sinA), wrist = b.copy(sp).addScaledVector(u, d);
  const toElbow = ce.subVectors(elbow, sp).normalize(), toWrist = cw.subVectors(wrist, elbow).normalize();
  aim(upper, fore, toElbow);
  aim(fore, hand, toWrist);
}

// Poses one staff copy for its post, after its mixer has played the idle. w (0..1) eases between the idle and the
// work pose, so a figure settles into work rather than snapping. Returns the hand targets (body frame) for tests.
export function poseStaff(rig, role, clock, act = 1, w = 1, variation = 0) {
  const pose = staffPose(role, clock, act);
  if (!rig || !pose || w <= 0) return null;
  const { body, bones } = rig;
  POSED.forEach((n, i) => rig.idle[i].copy(bones[n].quaternion));
  body.updateWorldMatrix(true, false);
  inv.copy(body.matrixWorld).invert();
  // The hands go where the pose's full lean would put them (so they still meet the tray, press or bag), but the
  // body only leans a little and the head nods less: staff work standing tall rather than hunched over the station.
  const spine = [bones[A + 'Spine'], bones[A + 'Spine2']];
  const lean = l => spine.forEach(bone => turnAbout(bone, X, l * .5));
  lean(pose.lean);
  const out = {}, arms = [['left', 1], ['right', -1]].filter(([arm]) => pose[arm]);
  arms.forEach(([arm, side]) => {
    const h = pose[arm], names = ARM[arm];
    inBody(bones[names[0]], sp); inBody(bones[names[1]], ep); inBody(bones[names[2]], hp);
    const r = ep.distanceTo(sp) + hp.distanceTo(ep);
    out[arm] = (rig.targets[arm] = rig.targets[arm] || new THREE.Vector3()).set(sp.x + side * h[0] * r, sp.y + h[1] * r, sp.z + h[2] * r);
  });
  spine.forEach((bone, i) => bone.quaternion.copy(rig.idle[i]));
  lean(pose.lean * UPRIGHT_LEAN);
  const accent = emphasis(role, clock || 0, act), personal = 1 + .14 * variation;
  turnAbout(spine[1], X, -CHEST_UP + .018 * accent * personal);
  turnAbout(spine[1], Y, .055 * pose.yaw + .006 * variation * accent);
  turnAbout(bones[A + 'Neck'], Y, pose.yaw * .5 * personal); turnAbout(bones[A + 'Head'], Y, pose.yaw * .5 * personal);
  turnAbout(bones[A + 'Head'], X, pose.pitch * UPRIGHT_NOD * personal);
  arms.forEach(([arm, side]) => reach(bones, ARM[arm], side, out[arm]));
  if (w < 1) POSED.forEach((n, i) => bones[n].quaternion.slerp(rig.idle[i], 1 - w));
  arms.forEach(([arm, side]) => {
    const contact = role === 'pack' || role === 'pickup' || role === 'window' || role === 'guard';
    relaxHand(bones[ARM[arm][2]], side, (clock || 0) + (side > 0 ? 0 : 1.9), w, accent, contact);
  });
  return out;
}
// Relaxes a working hand (after the mixer's idle has set it): a soft curl toward the palm with a slow, small sway,
// the palm turned in and the fingers drawn in. side is +1 for the left hand, -1 the right; w eases it in with the work
// pose. Only the hand bone itself turns and narrows, so where the hand reaches (the wrist) is unchanged.
const hq = new THREE.Quaternion(), he = new THREE.Euler();
export function relaxHand(hand, side, t, w = 1, accent = 0, contact = false) {
  if (!hand || w <= 0) return;
  const sway = Math.sin(t * .8) * .6 + Math.sin(t * 1.9 + 1) * .4;
  const free = contact ? 1 - .8 * accent : 1 - .4 * accent;
  he.set(w * (HAND_CURL - .05 * accent + HAND_SWAY * sway * free), -w * side * (HAND_TWIST - .04 * accent), w * side * HAND_SWAY * .5 * Math.sin(t * .6 + 2) * free);
  hand.quaternion.multiply(hq.setFromEuler(he));
  hand.scale.set(hand.scale.x * (1 - (1 - HAND_NARROW) * w), hand.scale.y * (1 - (1 - HAND_SHORT) * w), hand.scale.z);
}
// Where a hand is now, in the body frame (for tests).
export function handInBody(rig, arm) {
  rig.body.updateWorldMatrix(true, false);
  inv.copy(rig.body.matrixWorld).invert();
  const p = new THREE.Vector3();
  inBody(rig.bones[ARM[arm][2]], p);
  return p;
}

// A shopper carrying their pickup bag out: the right arm hangs a little out from the hip, nearly straight, so the bag
// clears the leg, and swings gently fore and aft with the stride (swing -1..1, from the walk). w (0..1) eases it in as
// the bag is handed over. Only the right upper arm and forearm turn; the walk or idle keeps everything else.
export const CARRY_HAND = [.2, -.96, .03];
export function poseCarry(rig, swing = 0, w = 1) {
  if (!rig || w <= 0) return null;
  const { body, bones } = rig, names = ARM.right, upper = bones[names[0]], fore = bones[names[1]];
  const restUpper = upper.quaternion.clone(), restFore = fore.quaternion.clone();
  body.updateWorldMatrix(true, false);
  inv.copy(body.matrixWorld).invert();
  inBody(upper, sp); inBody(fore, ep); inBody(bones[names[2]], hp);
  const r = ep.distanceTo(sp) + hp.distanceTo(ep), h = CARRY_HAND;
  const target = (rig.targets.carry = rig.targets.carry || new THREE.Vector3()).set(sp.x - h[0] * r, sp.y + (h[1] + Math.abs(swing) * .02) * r, sp.z + (h[2] + swing * .09) * r);
  reach(bones, names, -1, target);
  if (w < 1) { upper.quaternion.slerp(restUpper, 1 - w); fore.quaternion.slerp(restFore, 1 - w); }
  return target;
}
