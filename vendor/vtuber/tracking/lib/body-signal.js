// tracking/lib/body-signal.js  (BODY agent, VTuber v2)  ->  self.VTBodySignal / module.exports
//
// Raw MediaPipe PoseLandmarker + HandLandmarker results -> the `body` and `hands` parts of the `perf` message.
// Pure (no DOM): safe in a worker and in Node tests.
//
//   const sig = VTBodySignal.create({ mirror });
//   const { body, hands } = sig.process({ pose, hands }, tMs, { width, height });
//     pose  = PoseLandmarker.detectForVideo(...) result or null   (landmarks[0][33] {x,y,z,visibility}, worldLandmarks[0][33])
//     hands = HandLandmarker.detectForVideo(...) result or null   (landmarks[k][21], worldLandmarks[k][21], handedness[k][0])
//     tMs   = the capture time of the frame (ms, rising); width / height = the picture size in pixels (for the aspect)
//     optional third field `region: [x0, y0, x1, y1]` (fractions of the frame): the part of the frame that is real camera
//     picture. Live it is the whole frame (leave it out). The test footage is the STREAM picture, where the camera sits
//     inside a larger frame with black bands: points in the bands are not "in the picture".
//   VTBodySignal.fromRaw(frame) rebuilds that input from one frame of tmp/raw/<clip>.json (tools/record-raw.mjs).
//
// OUTPUT (protocol v2, V2-PLAN.md). "l" / "r" = the left / right side of the PICTURE THE VIEWER SEES, after `mirror`.
// +x = picture right, +y = up, +z = toward the camera. Lengths are in shoulder widths.
//   body: null | {
//     tilt, twist,          degrees. tilt + = clockwise on screen (picture-right shoulder lower). twist + = the chest turns toward picture right.
//     lean: [x, z],         chest shift against his own resting place: +x picture right, +z toward the camera
//     shrug: [l, r],        0..1
//     arms: { l: null | { wrist: [x,y,z], elbow: [x,y,z] | null, conf, src: 'hand' | 'pose' | 'edge' }, r: ... }
//                           origin = that side's shoulder. `elbow` is null when his elbow is not reliably in the picture.
//                           07/15: optional shoulder [x,y] is this origin relative to the shoulder midpoint, in head's frame.
//                           V7: src 'edge' = a hand that is only partly in the picture, at its bottom or side edge (fingers
//                           poking in, the wrist below the picture), or a wrist the pose model half sees right at the bottom
//                           edge. The place is rougher than a whole hand's (the avatar follows it more softly) and there is
//                           no hand shape with it unless most of the hand is inside. { edgeHands: false } switches both off.
//     head: [x, y, w],      ADDED: his head centre from the middle of the shoulders, and his head width (for hands near the head)
//     sw: number            ADDED: shoulder width as a share of the picture width (diagnostics)
//   }
//   hands: { l: null | { palm: [x,y,z], dir: [x,y,z], curl: [thumb, index, middle, ring, pinky] 0..1,
//                        pose: 'open'|'fist'|'point'|'peace'|'thumb'|null, conf, open: 0..1 (ADDED: 1 = flat hand) }, r: ...,
//            overFace: true | false }   ADDED (fix round): a detected hand (also one that was refused as an arm driver) lies
//                           over his lower face, between the nose and below the chin, within the face width. The face
//                           side holds the mouth / brows / lids while it is true. Always present; false when no hand is seen.
//                           palm = the direction the palm faces; dir = wrist toward the middle knuckle.
// A part that is not reliably seen is null. Nothing is held or guessed here: the avatar side (js/body.js) decides how to
// bridge a gap. The mirror is applied once, here, to the finished values (x flips, the sides swap, tilt and twist flip).
//
// Rules that keep the avatar honest (fix round, review findings 3, 6, 6b, 7):
//   * "Seen on two checks running" is counted in RUNS of the hand model, not in milliseconds: on a busy PC the body is
//     checked 4 to 8 times a second and a rule in ms would never confirm a hand. `hands: null` = the hand model was not
//     run for this frame (the tracker's load gate): no news, neither "a hand" nor "no hand".
//   * In a portrait an arm never STARTS from the pose model's wrist alone. A verified full-length subject can
//     supply visible elbows and wrists from a floor-locked body even when fingertips are too small to resolve.
//     In a portrait, the pose wrist drives an arm only where the hand model
//     also sees a hand at that wrist (two runs running for a new arm); after such evidence it may carry the arm on
//     while it stays sure and moves on smoothly from where the arm was (2 s at most). With his hands out of view the
//     pose model still reports wrists at 0.8+, jumping about: those never raise an arm.
//   * One hand found twice (two sizes: a cup or a phone in the hand does that) is one hand: it is never handed to the
//     other arm.
//   * A shoulder line that collapses to under 0.6 of his usual width, or stands at more than 40 degrees, is not a
//     seated body facing the camera (he leans in close and sideways, a shoulder is out of the picture): body = null
//     until the shoulders are back. His resting posture is not learned from such frames.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.VTBodySignal = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  const DEG = 180 / Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };
  const angle = (a, b) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG;

  /** One Euro filter (Casiez et al.): heavy smoothing when still, almost none when moving. */
  class OneEuro {
    constructor(minCutoff, beta, dCutoff) { this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff || 1; this.x = null; this.dx = 0; this.t = null; }
    static alpha(cutoff, dt) { return 1 / (1 + 1 / (2 * Math.PI * cutoff * dt)); }
    reset() { this.x = null; this.dx = 0; this.t = null; }
    filter(v, tMs) {
      if (this.x === null || this.t === null) { this.x = v; this.dx = 0; this.t = tMs; return v; }
      let dt = (tMs - this.t) / 1000;
      if (!(dt > 0)) return this.x;
      if (dt > 0.25) { this.x = v; this.dx = 0; this.t = tMs; return v; }   // a gap: start again, do not slide across it
      this.t = tMs;
      const raw = (v - this.x) / dt;
      this.dx += OneEuro.alpha(this.dCutoff, dt) * (raw - this.dx);
      this.x += OneEuro.alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (v - this.x);
      return this.x;
    }
  }
  class Euro3 {
    constructor(mc, beta) { this.f = [new OneEuro(mc, beta), new OneEuro(mc, beta), new OneEuro(mc, beta)]; }
    reset() { this.f.forEach((f) => f.reset()); }
    filter(v, t) { return [this.f[0].filter(v[0], t), this.f[1].filter(v[1], t), this.f[2].filter(v[2], t)]; }
  }
  /** His own resting value of a channel: settles quickly at the start, then follows very slowly. */
  class Baseline {
    constructor(tauSlow, tauUp) { this.tauSlow = tauSlow; this.tauUp = tauUp || 0; this.reset(); }
    reset() { this.b = null; this.age = 0; }
    update(v, dt) {
      if (this.b === null) { this.b = v; this.age = 0; return v; }
      let tau = this.age < 1.2 ? 0.35 : this.tauSlow;
      if (this.tauUp && v > this.b) tau = Math.min(tau, this.tauUp);
      this.b += (v - this.b) * (1 - Math.exp(-dt / tau));
      this.age += dt;
      return this.b;
    }
  }

  const DEFAULTS = {
    shoulderVis: 0.5,      // both shoulders must be at least this visible for a body
    elbowVis: 0.6,         // an elbow below this (or off the picture) is not passed on
    wristVis: 0.8,         // a wrist with no matched hand must be this visible (and inside the picture) to drive the arm at all...
    poseSupport: 0.45,     // ...AND the hand model must see a hand within this (shoulder widths) of it: a detection that could not be
                           // used as the arm's hand (half out of the picture) still proves a hand is there. Never the pose wrist alone.
    poseCarryMs: 2000,     // without such a detection the pose wrist may only carry on an arm that hand evidence started, for at most this long
                           // after the last evidence (his raised hand at the picture edge, too blurred for the hand model: 1.2 s in one clip)...
    poseJump: [0.12, 1.5], // ...and only while it moves on smoothly from where the arm was: at most [shoulder widths] + [shoulder widths
                           // a second] x the time since. A wrist the pose model makes up jumps about; one it tracks does not. A frame
                           // that jumps is left out (the avatar holds the arm); the carry goes on from the last good place.
                           // Measured on 16 clips against a 350 ms limit with a loose step: carried frames that led back to a real hand
                           // 93 -> 121, carried frames after which the hand was gone 111 -> 83 (longest such stretch 0.3 s).
    edge: 0.02,            // picture margin: a pose wrist closer to the edge than this (share of the picture) is not trusted
    elbowEdge: 0.03,       // the same for an elbow (his elbows sit right at the bottom edge: there the model is guessing)
    handInside: 14,        // of the 21 hand points, at least this many must be inside the picture
    handSize: [0.07, 1.2], // wrist to middle knuckle in shoulder widths: smaller or larger is not a hand (a hand held up to the lens is about 0.9)
    matchMax: 1.1,         // upper limit of the matching cost (distance + stickiness + label)
    wristGate: 0.8,        // a hand farther than this (shoulder widths) from an arm's clearly seen pose wrist is not that arm's hand...
    stickGate: 0.35,       // ...unless it is this close to where that arm's hand was a moment ago
    twinDist: 0.32,        // two detections with the same label and wrists closer than this are one hand seen twice
    twinCentre: 0.4,       // two detections whose centres are closer than this (in lengths of the larger hand) are one hand seen twice, whatever their labels and sizes...
    twinOverlap: 0.5, twinRatio: 0.8,     // ...and so are two where more than this share of the smaller one's box lies inside the other's
                           // box AND the smaller hand is under twinRatio of the larger one's length
    twinWristVis: 0.8, twinWrist: 0.35,   // (unless the pose model sees both wrists this clearly, one within this of each detection).
                           // Measured on 16 clips: one hand seen twice has 0.63 to 1.00 of its box inside the other (median 0.94 and
                           // up) at 0.15 to 0.77 of its size; two real hands 0.00 to 0.26 at 0.63 to 1.00 (a frame or two up to 0.9
                           // while two hands cross: the arm's hold covers those).
    confirmFrames: 2, confirmGapMs: 400,   // a hand not seen for confirmGapMs (or 2.5 body checks, whichever is longer) must show in this many checks running before it counts
    confirmWithinMs: 120,  // "running" = on the hand model's previous run, or within this many ms (at 30 a second: a miss of a frame or two between)
    runGapMs: 700,         // two runs further apart than this are not "running" (a pause)
    overFace: [0.5, -0.05, 0.75], overFaceMin: 3,   // the lower face in face widths from the nose: half width, from, to (down); hand points needed inside
    faceBox: [0.6, -0.9, 0.85], faceGhostMin: 8,    // the whole face (half width, from, to): a "hand" with this many of its 21 points on it...
    faceWrist: 0.7, faceWristVis: 0.5, faceHandSize: 0.12,   // ...is a hand only if a pose wrist the model half believes lies this near its wrist
                           // (shoulder widths) and it is not tiny. At the live thresholds the hand model reads his talking mouth and
                           // his jaw as a small "hand" for 5 to 13 frames at a time (measured: 20 such stretches in 7 of 16 clips; every
                           // real hand at the face had its wrist seen at 0.62 or more within 0.6).
    collapse: [0.6, 0.66], // the shoulder width under [0] of his usual one = no body; it is back at [1] (a little apart, so it does not flicker)
    collapseAdoptS: 5,     // a small but steady, level shoulder line for this long is his new distance, not a collapse
    tiltGarbage: 40,       // a shoulder line at more than this many degrees is not a seated body
    tiltLimit: 35, leanLimit: 1.2, twistLimit: 60,   // last-resort limits of what is sent
    stickiness: 0.6,       // weight of "the same hand as a moment ago" in the matching
    labelWeight: 0.3,      // weight of MediaPipe's left / right label in the matching
    camDist: 2.2,          // camera distance in shoulder widths (turns "the shoulders look bigger" into lean z)
    handDepth: 0.55,       // share of the hand-size depth cue in the wrist's z (the rest is the pose model's z)
    handScale: 1.0,        // correction of the hand model's size against the pose model's (1 = trust both)
    zRange: [-0.35, 1.6],  // limits of the wrist's z
    baselineS: 25,         // seconds: how slowly "his resting posture" follows him
    shrugFull: 0.11, shrugDead: 0.025, // shoulder rise (shoulder widths) that counts as a full shrug / is ignored
    // filters: [minCutoff Hz, beta]. Hand points arrive raw from MediaPipe; pose points are already smoothed there.
    fWristHand: [1.6, 4.0], fWristPose: [2.2, 3.0], fWristZ: [0.9, 1.0], fElbow: [1.6, 1.5],
    fPalm: [1.4, 2.0], fCurl: [2.5, 4.0], fTilt: [1.8, 0.08], fTwist: [1.0, 0.03], fLean: [1.5, 2.0], fShrug: [1.8, 1.5], fHead: [1.5, 1.0],
    poseHoldFrames: 3,     // a hand shape label must be seen this many frames in a row before it replaces the old one
    // --- V7: hands at the picture edge. In his show framing (head to mid-chest) a gesturing hand is mostly BELOW the
    //     picture and only grazes its bottom edge. Measured on 16 clips: "too few points inside" was the largest single
    //     reason a hand the model saw moved no arm (328 of 588 such frames). Such a hand now drives the arm as `edge`.
    edgeHands: true,
    edgeInside: 5,         // of the 21 hand points at least this many inside the picture (under handInside = an edge hand)...
    edgeTop: 2,            // ...and at most this many of the others beyond the TOP edge (a hand leaves by the bottom or a side)
    edgeConfirm: 3,        // an edge hand must show on this many runs of the hand model running (a whole hand: confirmFrames)...
    edgeWrist: 0.7, edgeWristVis: 0.3,   // ...or on confirmFrames when the pose model half sees that arm's wrist within this of it
    edgeShape: 10,         // with this many points inside the fingers are passed on as well (no named pose); with fewer, no hand shape
    edgeOut: 0.3,          // an edge wrist is never placed farther outside the picture than this (shoulder widths)
    // BODY2 (phone only): how much of the face's size / place change moves the shoulders the arms are measured from
    // (1 = all of it, the old way), and how slowly his resting face frame follows him (seconds).
    phoneSteady: true, phoneFollow: [0.5, 0.5], phoneBaseS: 6, phoneMoveS: 40,
    // a wrist the pose model sees in the bottom band of the picture with no hand model detection at all. It must be
    // seen at edgePoseVis or more for edgePoseFrames checks running (0.27 s at full rate) and move smoothly (poseJump).
    // Measured as qualifying frames: cropped clips with his hand really up under the picture 526 kept of 919, cropped
    // clips with no hand 0 of 61; his show clips, where the model puts a jumpy, half-believed wrist under his visible
    // elbows while he only talks (the "ghost arm" of the v2 review), 60 of 2,018 (0.55 and 4 checks let 871 through).
    edgePoseVis: 0.7, edgePoseBand: [0.2, 0.22], edgePoseFrames: 8, edgePoseGapMs: 250,
  };

  const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

  function create(options) {
    const P = Object.assign({}, DEFAULTS, options || {});
    let mirror = !!(options && options.mirror);
    // Only native 07 / 15 consume contact, opposition and per-joint measurements.
    let nativeHands = false;
    const debug = {};
    let S;
    const sideState = () => ({
      wrist: new Euro3(P.fWristHand[0], P.fWristHand[1]), wristSrc: null, wz: new OneEuro(P.fWristZ[0], P.fWristZ[1]), elbow: new Euro3(P.fElbow[0], P.fElbow[1]),
      palm: new Euro3(P.fPalm[0], P.fPalm[1]), dir: new Euro3(P.fPalm[0], P.fPalm[1]), curl: [0, 1, 2, 3, 4].map(() => new OneEuro(P.fCurl[0], P.fCurl[1])),
      shrug: new OneEuro(P.fShrug[0], P.fShrug[1]), shrugBase: new Baseline(P.baselineS, 1.0), shrugPic: new Baseline(P.baselineS, 1.0),
      prev: null, prevT: -1e9, pose: null, cand: null, candN: 0, streak: 0, lastHandT: null, lastHandRun: -9, outT: null,
      cached: null, known: null, joints: null,
      supStreak: 0, lastSupT: -1e9, lastSupRun: -9, evT: null, armT: null, armPx: null, epN: 0, epT: -1e9, epPx: null,
    });
    function reset() {
      S = {
        t: null,
        // anatomical sides: L = his left (pose points 11, 13, 15), R = his right (12, 14, 16)
        L: sideState(), R: sideState(),
        tilt: new OneEuro(P.fTilt[0], P.fTilt[1]), twist: new OneEuro(P.fTwist[0], P.fTwist[1]), leanX: new OneEuro(P.fLean[0], P.fLean[1]), leanZ: new OneEuro(P.fLean[0] * 0.6, P.fLean[1]),
        head: new Euro3(P.fHead[0], P.fHead[1]),
        shoulder: new Euro3(P.fWristHand[0], P.fWristHand[1]),
        bTilt: new Baseline(P.baselineS), bTwist: new Baseline(P.baselineS), bMid: new Baseline(P.baselineS), bUnit: new Baseline(P.baselineS), bHeadW: new Baseline(P.baselineS, 1.0),
        votes: { Left: { L: 1, R: 0 }, Right: { L: 0, R: 1 } },     // MediaPipe's label -> which arm it really was (learned from positions)
        dtAvg: null,                    // the usual time between two body checks (ms)
        handAt: -Infinity, phoneLabels: 0, phoneVotes: 0, phonePair: null,
        runN: 0,                        // runs of the hand model so far
        collapsed: false, lowT: null, lowRef: 0, wide: null,
        over: false, overT: -1e9, ofStreak: 0, ofT: -1e9, ofRun: -9,
      };
    }
    reset();

    /** BODY2: the phone's resting face frame (slow), and the frame the arms are measured in (see phoneFollow). */
    function steadyFrame(f, tMs, W, H) {
      let b = S.pf;
      if (b && (b.W !== W || b.H !== H || !(tMs - b.seen < 4000) || tMs < b.t - 1)) b = S.pf = null;
      if (!f) return b ? { x: b.x, y: b.y, width: b.w } : null;
      if (!b) { b = S.pf = { W, H, x: f.x, y: f.y, w: f.width, t: tMs, seen: tMs, age: 0 }; }
      else {
        const dt = clamp((tMs - b.t) / 1000, 0, 0.5);
        // A lean (the face clearly nearer / farther / off its resting place) is not a new resting place: hold the
        // baseline still so a lean held 20 s looks like a short one and sitting up is instant. Only a change that
        // lasts phoneMoveS (he moved the chair or the phone) is taken as the new rest, at the normal rate.
        const devOf = (r) => Math.max(Math.abs(Math.log(Math.max(1e-3, f.width / r.w))) / 0.12, Math.hypot(f.x - r.x, f.y - r.y) / (0.3 * r.w));
        const dev = devOf(b);
        const off0 = b.off || 0;
        // A hand that stayed at its old image position through a long
        // lean is evidence the chair and phone have not moved together.
        // Only fresh tracked hands count. A chair move without that anchor
        // still recenters, and explicit recalibration clears these samples.
        let planted = false;
        for (const side of ['L','R']) {
          const a = S[side], p = a.armPx;
          if (!p || a.wristSrc !== 'hand' || tMs - a.armT < 0 || tMs - a.armT > 250) continue;
          if (dev <= .35 && b.age > 1.2) b[side] = p;
          else if (b[side] && Math.hypot(p[0] - b[side][0], p[1] - b[side][1]) < .20 * b.w) planted = true;
        }
        b.off = dev > .35 && (!planted || off0 >= P.phoneMoveS) ? off0 + dt : 0;
        if (off0 < P.phoneMoveS && b.off >= P.phoneMoveS && b.home) b.prev = b.home;   // remember where he sat before the move
        const hold = clamp((dev - 0.15) / 0.2, 0, 1) * (b.off < P.phoneMoveS ? 1 : 0);
        // back at his usual place (or where he sat before a move): take it again at once (no seconds of creep)
        const back = dev > 0.35 && [b.home, b.prev].find((r) => r && devOf(r) < 0.35);
        if (back) { b.x = back.x; b.y = back.y; b.w = back.w; b.off = 0; }
        const k = b.age < 1.2 ? 1 - Math.exp(-dt / 0.35) : (1 - hold) * (1 - Math.exp(-dt / P.phoneBaseS));
        b.x += (f.x - b.x) * k; b.y += (f.y - b.y) * k; b.w += (f.width - b.w) * k; b.age += dt; b.t = tMs; b.seen = tMs;
        if (dev <= .35 && b.age > 1.2) b.home = { x: b.x, y: b.y, w: b.w };   // his usual (settled) place
      }
      const [fs, fp] = P.phoneFollow;
      return { x: b.x + fp * (f.x - b.x), y: b.y + fp * (f.y - b.y), width: b.w * Math.pow(Math.max(1e-3, f.width / b.w), fs) };
    }
    function resetDistance(){
      // Keep the host's tilt, deliberate turns and hand confirmations.
      // These channels alone depend on where the camera is in the room.
      S.pf = S.phonePair = null;
      S.bUnit.reset(); S.bMid.reset(); S.bHeadW.reset(); S.shoulder.reset();
      for(const side of ['L','R']){
        S[side].shrugPic.reset(); S[side].shrugBase.reset();
      }
      S.lowT=null; S.collapsed=false; S.wide=null;
    }

    // Winding of the wrist and knuckles in measured 3D. A palm seen
    // edge-on or only partly in frame cannot settle a side disagreement.
    function palmWinding(c) {
      const o=c.world[0], i=c.world[5], p=c.world[17];
      const a=[i.x-o.x,i.y-o.y,i.z-o.z], b=[p.x-o.x,p.y-o.y,p.z-o.z];
      const n=cross(a,b), area=len(n);
      return area>.0003 && Math.abs(n[2])>.55*area ? Math.sign(n[2]) : 0;
    }

    // A pair can disappear below the crop and come back folded across the
    // chest. Keep a brief reference from independently observed spread hands.
    // Labels alone can flap. Palm winding alone reverses when palms turn over.
    const completePalm=c=>!c.approximate&&!c.edge&&c.score>=.8&&
      (c.label==='Left'||c.label==='Right')&&c.pts.every(p=>p.x>.012&&p.x<.988&&p.y>.012&&p.y<.988);
    function phoneReturn(a,b,first,spreadPair,frame,at) {
      const old=S.phonePair;
      const labels=a.label==='Left'?1:-1;
      const clear=a.label!==b.label&&completePalm(a)&&completePalm(b);
      const winding=clear?palmWinding(a):0;
      const pair=winding&&winding===-palmWinding(b)?winding:0;
      // A momentary label reversal before loss must not rewrite the reference.
      if(old?.count>=3&&!first&&!old.crossed&&labels!==old.labels&&S.phoneVotes<3)return null;
      if(old?.count>=3&&(first||old.crossed)){
        const flipped=labels!==old.labels;
        const opposite=old.winding&&pair&&pair!==old.winding;
        if(clear&&opposite&&flipped){
          // Wait for a second independent observation before moving either
          // arm. Never count a replay or a one-frame change in both labels.
          if(first&&!(Number.isFinite(old.pending)&&at>old.pending&&at-old.pending<=220)){
            old.pending=at;
            return 'wait';
          }
          old.pending=null;old.disputed=false;old.crossed=true;old.at=at;
          return 'crossed';
        }
        old.pending=null;
        if(!clear||opposite||flipped){
          // An unresolved pair does not refresh an absent hand. Keep the
          // disagreement only while the conflicting detections continue.
          if(clear)old.at=at;
          return 'wait';
        }
        old.crossed=false;
        spreadPair=true;
      }
      if(spreadPair&&clear){
        const same=old&&old.labels===labels&&old.winding===pair&&at-old.at<=220;
        S.phonePair={labels,winding:pair,at,count:same?Math.min(3,old.count+1):1,
          x:frame.x,y:frame.y,width:frame.width,w:frame.w,h:frame.h};
        return 'spread';
      }
      return null;
    }

    function handFeatures(lm, world, side) {
      // world points: x right, y DOWN, z AWAY from the camera -> x right, y up, z toward the camera
      const w = (i) => [world[i].x, -world[i].y, -world[i].z];
      const p0 = w(0), v5 = sub(w(5), p0), v17 = sub(w(17), p0), v9 = sub(w(9), p0);
      const dir = norm(v9);
      const area = cross(v5, v17);
      let palm = norm(area);          // right hand: the palm faces this way
      if (side === 'L') palm = [-palm[0], -palm[1], -palm[2]];
      // Resolve flexion separately from spread on the two fitted hands.
      // Positive splay is always toward the thumb, also after mirroring.
      // These measurements decorate the render. They never feed labelOf.
      const crossHand=cross(palm,dir);
      const solve=nativeHands&&len(v9)>1e-5&&len(area)>1e-8&&len(crossHand)>.82;
      const across=solve?norm(crossHand):null;
      const sign=solve&&dot(across,sub(v5,v17))<0?-1:1;
      const normal=solve?norm(cross(dir,across)):null;
      const curl=[],joints=solve?[]:null,fan=solve?[]:null;
      for (let f = 0; f < 5; f++) {
        const c = FINGERS[f], a = w(c[0]), b = w(c[1]), d = w(c[2]), e = w(c[3]);
        const base=sub(b,a),middle=sub(d,b),end=sub(e,d);
        const mid=angle(base,middle),tip=angle(middle,end);
        if (f === 0) curl.push(clamp((mid+tip-25)/70,0,1));
        else curl.push(clamp((angle(sub(a,p0),base)+mid+tip-35)/190,0,1));
        if(!solve)continue;
        if(!f){
          // The thumb's base opposes the palm, not a fifth knuckle in line.
          joints.push(curl[0],clamp((mid-11)/40,0,1),clamp((tip-7)/38,0,1));
          continue;
        }
        const proximal=norm(base);
        const front=dot(dir,proximal),sideways=sign*dot(across,proximal);
        const flex=DEG*Math.atan2(dot(normal,proximal),Math.hypot(front,sideways));
        joints.push(clamp((flex-4)/67,0,1),clamp((mid-5)/86,0,1),clamp((tip-4)/54,0,1));
        // Don't infer which way the fingers fan when aiming into the palm.
        const visible=clamp((front-.22)/.42,0,1);
        fan.push(clamp(DEG*Math.atan2(sideways,Math.max(front,.22))/32,-1,1)*visible);
      }
      if(solve)joints.push(...fan);
      // thumb held away from the hand (for "thumb"): its tip far from the index knuckle, in palm lengths
      const thumbOut = len(sub(w(4), w(5))) / (len(v9) || 1);
      // Wrist, index and pinky nearly collinear. Their normal can flip
      // on a one-pixel shift when a phone sends only image landmarks.
      return { dir, palm, curl, thumbOut, joints, weakRoll: len(area) < .10 * dot(v9, v9) };
    }
    function labelOf(curl, thumbOut) {
      const [t, i, m, r, p] = curl;
      if (i < 0.35 && m < 0.35 && r < 0.4 && p < 0.45) return 'open';
      if (i < 0.3 && m < 0.3 && r > 0.5 && p > 0.5) return 'peace';
      if (i < 0.3 && m > 0.5 && r > 0.5 && p > 0.5) return 'point';
      if (i > 0.55 && m > 0.55 && r > 0.55 && p > 0.5) return t < 0.35 && thumbOut > 0.6 ? 'thumb' : 'fist';
      return null;
    }

    function process(input, tMs, dims) {
      const W = (dims && dims.width) || 1, H = (dims && dims.height) || 1;
      const RG = dims && Array.isArray(dims.region) && dims.region.length === 4 ? dims.region : [0, 0, 1, 1];
      const rw = RG[2] - RG[0], rh = RG[3] - RG[1];
      /** is the point inside the camera picture, `m` (a share of the picture) away from its edges? */
      const inPic = (p, m) => p.x >= RG[0] + m * rw && p.x <= RG[2] - m * rw && p.y >= RG[1] + m * rh && p.y <= RG[3] - m * rh;
      if (S.t !== null && tMs < S.t - 1) reset();
      if (S.t !== null) {
        const gap = tMs - S.t;
        // the real time between body checks: 33 ms on a free PC, 130 to 250 ms on a busy one
        if (gap > 0 && gap <= 1000) S.dtAvg = S.dtAvg === null ? clamp(gap, 10, 500) : S.dtAvg + 0.3 * (clamp(gap, 10, 500) - S.dtAvg);
        // a pause: nothing that was "running" before it is still running after it
        if (gap > 1000) {
          S.phonePair=null;
          for (const k of ['L', 'R']) {
            const st = S[k];
            st.streak = st.supStreak = 0; st.armT = st.evT = st.lastHandT = null;
            if (nativeHands) {
              st.outT = st.cached = st.known = st.pose = st.cand = null; st.candN = 0;
              st.lastSupT = st.prevT = -1e9;
            }
          }
          S.ofStreak = 0; S.over = false;
        }
      }
      const dt = S.t === null ? 1 / 30 : clamp((tMs - S.t) / 1000, 0.001, 0.25);
      S.t = tMs;
      const poseRes = input && input.pose, result = input && input.hands;
      // The fast hand worker runs independently of Pose. An unchanged capture
      // is still the same measurement, even if a new pose has arrived. Never
      // vote twice, reassign it to the other arm, advance its curl filters, or
      // turn one ghost detection into a confirmed hand. An actual zero-hand
      // result is a new observation. Null means the detector did not run.
      const handAt = nativeHands && Number.isFinite(input?.handAt) ? input.handAt : tMs;
      const aligned = !nativeHands || Math.abs(tMs - handAt) <= 180;
      const replay = nativeHands && !!result && aligned && handAt === S.handAt;
      const handRan = !!result && aligned && (!nativeHands || handAt > S.handAt);
      const handRes = handRan ? result : null;
      if (handRan) { S.runN++; S.handAt = handAt; }
      const dtB = S.dtAvg === null ? 33 : S.dtAvg;
      const gapOk = Math.max(P.confirmGapMs, 2.5 * dtB);      // "a moment ago", in the body's own rhythm
      const lm = poseRes && poseRes.landmarks && poseRes.landmarks[0] || null;
      const wl = poseRes && poseRes.worldLandmarks && poseRes.worldLandmarks[0] || null;
      const px = (p) => [p.x * W, p.y * H];
      const vis = (i) => (lm[i].visibility == null ? 1 : lm[i].visibility);
      const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      // Phone v1 has no shoulder or elbow observations. Keep the measured
      // hand stream independent of Pose and give the native IK solver a
      // shoulder-relative target in the same units as its desktop input.
      // This frame is local to the phone. A missing desktop skeleton never
      // opts into it and it cannot supply legs or trigger a body calibration.
      const handset = nativeHands && input?.phone === true && W > 1 && H > 1;
      const frame = handset && input.armFrame;
      const framed = !!frame && frame.w === W && frame.h === H &&
        Number.isFinite(frame.x+frame.y+frame.width) && frame.width > 0 &&
        tMs - frame.at >= -155 && tMs - frame.at <= 540;
      const scoreOnly = handset && Number.isFinite(input.scoreOnlyAt) &&
        tMs-input.scoreOnlyAt>=-125 && tMs-input.scoreOnlyAt<220;
      // BODY2 (Dec 19 playtest: "as I move closer and farther the arms go crazy"): the phone's shoulders are placed from
      // his FACE. Taken frame by frame, a lean toward the lens grew the span and pulled the shoulders down onto still
      // hands (wrist -0.93 -> -0.27 shoulder widths for a 22 degree lean): the arms rose. The shoulders now follow the
      // face only partly (phoneFollow = [scale, place]) around his slow resting frame (phoneBaseS), and keep that
      // resting frame through a short face loss instead of jumping to a fixed guess. phoneSteady:false = as before.
      const steady = handset && P.phoneSteady ? steadyFrame(framed ? frame : null, tMs, W, H) : null;
      const phoneSpan = handset ? clamp(steady ? steady.width*2.32 : framed ? frame.width*2.32 : Math.min(.66*W,.48*H),
        .16*Math.min(W,H),1.6*Math.min(W,H)) : 0;
      const phoneX = steady ? steady.x : framed ? frame.x : .5*W, phoneY = steady ? steady.y : framed ? frame.y : .35*H;

      // ---------------------------------------------------------------- the body frame (un-mirrored picture, his own L / R)
      let bodyOk = !!(lm && lm.length >= 25 && vis(11) >= P.shoulderVis && vis(12) >= P.shoulderVis);
      let unit = 0, sL = null, sR = null, twistRaw = 0, swWorld = 0.34;
      if (bodyOk) {
        sL = px(lm[11]); sR = px(lm[12]);
        const sw2 = d2(sL, sR);
        if (wl && wl[11] && wl[12]) {
          const a = wl[11], b = wl[12];
          twistRaw = Math.atan2(a.z - b.z, a.x - b.x) * DEG;          // + = toward picture right (un-mirrored)
          swWorld = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) || 0.34;
        }
        unit = sw2 / Math.max(0.6, Math.cos(clamp(twistRaw, -50, 50) / DEG));   // the shoulder width he would show facing the camera
        if (!(unit > 4)) bodyOk = false;
      }
      // Is this a seated body facing the camera at all? When he leans in close and sideways one shoulder leaves the
      // picture and the pose model squeezes both shoulders into what is left: the width collapses, the line stands on
      // end. Such frames are no body (and his resting posture is not learned from them).
      let tiltRaw = 0;
      if (bodyOk) {
        tiltRaw = Math.atan2(sL[1] - sR[1], sL[0] - sR[0]) * DEG;          // + = picture-right shoulder (his left) lower = clockwise
        // A desk calibration must not suppress arms for five seconds
        // when the performer steps back to dance. Require the same frame's
        // verified legs, a believable shoulder projection at their distance
        // and two distinct, stable observations. One squeezed shoulder or
        // an unobserved foot can never lift the ordinary close-up guard.
        const scale = nativeHands && input?.fullBodyScale;
        const ratio = scale > 0 ? unit / (swWorld * scale) : 0;
        const candidate = ratio >= .68 && ratio <= 1.44 && S.bUnit.b > 0 &&
          unit < .79 * S.bUnit.b && Math.abs(tiltRaw) < P.tiltGarbage &&
          Math.abs(twistRaw) < 54 && inPic(lm[11],.012) && inPic(lm[12],.012);
        if (candidate) {
          const old = S.wide;
          if (old && tMs > old.at && tMs-old.at <= clamp(3*dtB,160,355) &&
              Math.abs(unit/old.unit-1) < .16 && Math.abs(scale/old.scale-1) < .16) resetDistance();
          else if (!old || tMs > old.at) S.wide = { at:tMs, unit, scale };
        } else S.wide = null;
        const base = S.bUnit.b;
        let bad = Math.abs(tiltRaw) > P.tiltGarbage;
        if (!bad && base !== null && S.bUnit.age >= 1) bad = unit < P.collapse[S.collapsed ? 1 : 0] * base;
        if (bad) {
          // unless he has really moved back for good: small, but steady and level for some seconds = his new distance
          if (S.lowT === null || Math.abs(unit - S.lowRef) > 0.2 * S.lowRef || Math.abs(tiltRaw) > 25) { S.lowT = tMs; S.lowRef = unit; }
          else if (tMs - S.lowT > P.collapseAdoptS * 1000) {
            bad = false;
            for (const b of [S.bTilt, S.bTwist, S.bMid, S.bUnit, S.bHeadW]) b.reset();
            for (const k of ['L', 'R']) { S[k].shrugBase.reset(); S[k].shrugPic.reset(); }
          }
        }
        if (!bad) S.lowT = null;
        S.collapsed = bad;
        if (bad) { bodyOk = false; unit = base || 0; }      // hands are still measured against his usual shoulder width
      }

      if (!bodyOk && (!lm || !input?.fullBodyScale)) S.wide=null;
      // An unreliable skeleton must not erase valid phone wrists.
      const phone = handset && !bodyOk;
      if (phone) unit=0;
      // In compact phone mode the saved camera frame can locate the
      // shoulders without inventing a current head. A real frame, even
      // the steady one carried through a brief loss, always wins.
      const rest = phone && P.phoneSteady && !framed && input.armRest;
      const calibrated = rest && rest.w === W && rest.h === H &&
        Number.isFinite(rest.x+rest.y+rest.width+rest.at) && handAt-rest.at >= -125 && handAt-rest.at < 220 &&
        rest.x > 0 && rest.x < W && rest.y > 0 && rest.y < H &&
        rest.width*2.32 >= .16*Math.min(W,H) && rest.width*2.32 <= 1.6*Math.min(W,H);
      const fitted = calibrated && !steady;
      const armSpan = fitted ? rest.width*2.32 : phoneSpan;
      // The wrist is relative to its own shoulder, but the ears are measured
      // from the midpoint. Preserve the actual half-span for near-face IK.
      // Use this Pose picture, before subtracting the host's resting tilt.
      // Keep a single symmetric pair, filtered on the same clock as the wrist.
      let shoulder = null;
      if (nativeHands && bodyOk) {
        const trust = inPic(lm[11], .01) && inPic(lm[12], .01) ? clamp(Math.min(
          (Math.min(vis(11), vis(12)) - P.shoulderVis) / .25,
          (P.tiltGarbage - Math.abs(tiltRaw)) / 16, (62 - Math.abs(twistRaw)) / 20
        ), 0, 1) : 0;
        const k = trust * trust * (3 - 2 * trust);
        const dx = clamp((sL[0] - sR[0]) / (2 * unit), .28, .5);
        const dy = clamp((sR[1] - sL[1]) / (2 * unit), -.23, .23);
        shoulder = S.shoulder.filter([.5 + k * (dx - .5), k * dy, 0], tMs);
      } else if (nativeHands) S.shoulder.reset();
      // ---------------------------------------------------------------- hands: which arm is each one on
      const cands = [];
      const dets = [];        // every detection of the hand model that has the size of a hand: also those that cannot drive an arm
      const hl = handRes && handRes.landmarks || [];
      const hw = handRes && handRes.worldLandmarks || [];
      const hh = handRes && (handRes.handedness || handRes.handednesses) || [];
      // his face in the picture, from the pose points: the nose, "across" = along the ear line (the eye line when that
      // gives more), "down" = square to it, in face widths. Used twice: to throw out his own mouth read as a hand, and
      // for `hands.overFace`.
      let face = null;
      if (lm && lm.length >= 9 && vis(0) >= 0.5) {
        const nose = px(lm[0]);
        let a = px(lm[5]), b = px(lm[2]), fw = d2(a, b) * 2.3;                      // eye to eye is about 0.43 of the face width
        if (vis(7) >= 0.3 && vis(8) >= 0.3) { const ea = px(lm[8]), eb = px(lm[7]), w2 = d2(ea, eb); if (w2 > fw) { a = ea; b = eb; fw = w2; } }
        if (unit) fw = clamp(fw, 0.3 * unit, 0.8 * unit);
        const dl = d2(a, b);
        if (fw > 4 && dl > 1) face = { nose, ux: (b[0] - a[0]) / dl, uy: (b[1] - a[1]) / dl, fw };
      }
      /** how many of a detection's points lie in a box on the face: [half width, from, to] in face widths from the nose */
      const onFace = (pts, box) => {
        let n = 0;
        for (const q of pts) {
          const x = q.x * W - face.nose[0], y = q.y * H - face.nose[1];
          const across = (x * face.ux + y * face.uy) / face.fw, down = (-x * face.uy + y * face.ux) / face.fw;
          if (Math.abs(across) <= box[0] && down >= box[1] && down <= box[2]) n++;
        }
        return n;
      };
      for (let k = 0; k < hl.length; k++) {
        const pts = hl[k];
        if (!pts || pts.length < 21) continue;
        const wrist = px(pts[0]), mid = px(pts[9]);
        // a real hand is neither a dot nor a giant: wrist to middle knuckle against the shoulders (when they are known)
        const sz = unit ? d2(wrist, mid) / unit : null;
        if (sz !== null && (sz < P.handSize[0] || sz > P.handSize[1])) continue;
        // A "hand" lying on his face: the hand model, run as willingly as the live tracker runs it, reads his talking
        // mouth or his jaw as a small hand. A real hand at the face is held up by an arm the pose model sees.
        if (face && onFace(pts, P.faceBox) >= P.faceGhostMin) {
          let arm = false;
          if (unit) for (const wi of [15, 16]) if (vis(wi) >= P.faceWristVis && d2(wrist, px(lm[wi])) <= P.faceWrist * unit) arm = true;
          if (!arm || sz < P.faceHandSize) continue;
        }
        const det = { k, pts, cand: null, out: false };
        dets.push(det);
        // Older phones can omit world points. In that case image z, like
        // image x, is in picture widths. Use the observed proportions for
        // finger bending, but never call this a verified contact for effects.
        let world = hw[k], approximate = false;
        if (!world || world.length < 21) {
          if (!phone) continue;
          approximate = true;
          world = pts.map(p=>({x:p.x,y:p.y*H/W,z:p.z || 0}));
        }
        if (phone && (Math.max(d2(wrist,mid),d2(px(pts[5]),px(pts[17]))) < .045*phoneSpan ||
          Math.hypot(world[9].x-world[0].x,world[9].y-world[0].y,world[9].z-world[0].z)<1e-5)) continue;
        let inside = 0, cx = 0, cy = 0, above = 0;
        for (const p of pts) { if (inPic(p, 0)) inside++; else if (p.y < RG[1]) above++; cx += p.x * W; cy += p.y * H; }
        // V7: a hand half out of the picture at its bottom or side edge is still his hand (see `edgeHands` in the tuning)
        const edgeHand = inside < P.handInside;
        if (edgeHand && !(P.edgeHands && inside >= P.edgeInside && above <= P.edgeTop)) continue;
        const cat = hh[k] && hh[k][0] || null;
        // cen = the middle of the 21 points; len = wrist to middle knuckle to middle fingertip
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const p of pts) { const x = p.x * W, y = p.y * H; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        det.cand = { k, wrist, mid, cen: [cx / 21, cy / 21], len: d2(wrist, mid) + d2(mid, px(pts[12])), box: [x0, y0, x1, y1], label: cat ? cat.categoryName : null, score: cat && cat.score != null ? cat.score : 0.5, pts, world, approximate, det, twinOf: null, edge: edgeHand, inside };
        cands.push(det.cand);
      }
      // The same hand found twice: keep one. It happens when a hand is blurred or half out of the picture (two
      // detections of about one size at one place), and when he holds something: a cup at the mouth is reported as a
      // large hand AND a smaller one inside it, often with different labels. The second copy must never become the
      // OTHER arm's hand (three of three drinks sent the wrong hand to the mouth).
      {
        const ref0 = unit || (phone ? Math.min(.30*W,phoneSpan) : .30*W);
        // which copy is the hand: the one at a pose wrist the model is sure of, else the larger, else the surer
        const fit = (c) => { let f = 9; if (bodyOk) for (const wi of [15, 16]) if (vis(wi) >= 0.5) f = Math.min(f, d2(c.wrist, px(lm[wi])) / ref0); return f; };
        for (let a = 0; a < cands.length; a++) for (let b = a + 1; b < cands.length; b++) {
          const A = cands[a], B = cands[b];
          if (A.drop || B.drop) continue;
          const dw = d2(A.wrist, B.wrist) / ref0, dm = d2(A.mid, B.mid) / ref0;
          const ix = Math.min(A.box[2], B.box[2]) - Math.max(A.box[0], B.box[0]), iy = Math.min(A.box[3], B.box[3]) - Math.max(A.box[1], B.box[1]);
          const small = Math.min((A.box[2] - A.box[0]) * (A.box[3] - A.box[1]), (B.box[2] - B.box[0]) * (B.box[3] - B.box[1]));
          let stacked = d2(A.cen, B.cen) / Math.max(A.len, B.len, 1e-6) < P.twinCentre;
          if (!stacked && ix > 0 && iy > 0 && ix * iy > P.twinOverlap * small && Math.min(A.len, B.len) < P.twinRatio * Math.max(A.len, B.len)) {
            // one box inside the other, one hand clearly smaller: one hand twice, unless the pose model clearly sees
            // BOTH wrists, one at each (his two hands really are together, one nearer the camera)
            const at = (c, wi) => vis(wi) >= P.twinWristVis && d2(c.wrist, px(lm[wi])) / ref0 <= P.twinWrist;
            stacked = !(bodyOk && ((at(A, 15) && at(B, 16)) || (at(A, 16) && at(B, 15))));
          }
          const alike = (dw < 0.14 && dm < 0.14) || (A.label === B.label && dw < P.twinDist && dm < P.twinDist);
          if (!stacked && !alike) continue;
          let lose;
          if (A.edge !== B.edge) lose = A.edge ? A : B;            // V7: the whole hand, not its copy at the edge
          else if (!stacked) lose = A.score >= B.score ? B : A;
          else {
            const fa = fit(A), fb = fit(B);
            if (Math.abs(fa - fb) > 0.15) lose = fa < fb ? B : A;
            else if (Math.abs(A.len - B.len) > 0.15 * Math.max(A.len, B.len)) lose = A.len > B.len ? B : A;
            else lose = A.score >= B.score ? B : A;
          }
          lose.drop = true; lose.twinOf = lose === A ? B : A;
        }
        for (let a = cands.length - 1; a >= 0; a--) if (cands[a].drop) cands.splice(a, 1);
      }
      const labelSide = (label) => { const v = S.votes[label]; if (!v) return null; return v.L >= v.R ? 'L' : 'R'; };
      const labelTrust = (label) => { const v = S.votes[label]; if (!v) return 0; const n = v.L + v.R; return Math.abs(v.L - v.R) / n; };
      const assign = { L: null, R: null };
      const ref = unit || phoneSpan || 0.5 * W;
      // A model's handedness is a hint, not the arm's identity. In the
      // unmirrored picture the host's right shoulder starts on image left.
      // Learn the phone's convention from a spread pair *before* a cross.
      // Do not relearn it from crossed palms, a lone label or an occlusion.
      const recent = s => S[s].prev && tMs-S[s].prevT < Math.min(285,gapOk);
      // The phone's fingers and PC pose worker use independent clocks.
      // A delayed pose can describe the previous beat, with wrists at the
      // opposite heights. It still locates the shoulders, but must not veto
      // or exchange newer high-confidence hand observations.
      const lagPose=handset && bodyOk && Number.isFinite(input.poseAt) &&
        Math.abs(handAt-input.poseAt)>55;
      const midX=handset && bodyOk ? .5*(sL[0]+sR[0]) : phoneX;
      let spreadPair=false,recoveredLeft=null,waitForPair=false;
      // Use the actual wrist chain whenever available. A pose-only update
      // between two phone observations cannot cast another vote.
      const prior=S.phonePair, noWrists=!bodyOk||lagPose||
        [15,16].every(i=>vis(i)<.5||!inPic(lm[i],.01));
      const canCompare=handset&&framed&&noWrists;
      if(prior&&(tMs-prior.at>1550||W!==prior.w||H!==prior.h||
          handRan&&(!canCompare||Math.abs(Math.log(frame.width/prior.width))>.24||
            Math.hypot(frame.x-prior.x,frame.y-prior.y)>.82*prior.width)))S.phonePair=null;
      else if(prior&&handRan&&cands.length!==2)prior.pending=null;
      if (handset && cands.length===2) {
        const [a,b] = cands[0].wrist[0]<cands[1].wrist[0] ? cands : [cands[1],cands[0]];
        const first = !recent('L') && !recent('R');
        const spread = a.wrist[0]<midX-.16*ref && b.wrist[0]>midX+.16*ref;
        // If two wrists are spread on their own sides in both pictures,
        // a simultaneous up/down swap is not evidence that both arms
        // crossed. Camera changes can also flip every classifier label.
        // Reacquiring with folded arms must not teach the opposite hand
        // convention. A fresh, visible chain on *both* sides can prove a
        // crossing. Stale pose, uncertain elbows or near-touching wrists
        // still use the ordinary continuity and spread checks.
        const crossed=spread && bodyOk && Number.isFinite(input.poseAt) && !lagPose &&
          [0,1].every(i=>{
            const elbow=px(lm[13+i]), wrist=px(lm[15+i]);
            return vis(13+i)>.7 && vis(15+i)>.75 &&
              inPic(lm[13+i],.01) && inPic(lm[15+i],.01) &&
              d2(elbow,i?sR:sL)<1.22*ref && d2(elbow,wrist)<1.22*ref &&
              d2((i?b:a).wrist,wrist)<.14*ref;
          });
        spreadPair=spread && !crossed && (first || (recent('R') && recent('L') &&
          S.R.prev[0]<midX-.12*ref && S.L.prev[0]>midX+.12*ref));
        if(canCompare&&spread&&!crossed){
          const result=phoneReturn(a,b,first,spreadPair,frame,handAt);
          if(result==='crossed')recoveredLeft=a;
          if(result==='wait'){waitForPair=true;S.phonePair.disputed=true;}
          if(result)spreadPair=result==='spread';
        }
        if (spreadPair && a.label && b.label && a.label!==b.label && Math.min(a.score,b.score)>=.72) {
          const next=a.label==='Left'?1:-1;
          if (first || !S.phoneLabels || next===S.phoneLabels || ++S.phoneVotes>=4) {
            S.phoneLabels=next; S.phoneVotes=0;
          }
        } else S.phoneVotes=0;
      } else if (handset) S.phoneVotes=0;
      // A solo return cannot resolve an earlier disagreement by proximity.
      // A clear label on its own side may resume immediately. A single
      // detection never extends the pair's lifetime, even if it persists.
      let singleSide=null;
      const pair=S.phonePair;
      if(canCompare&&(pair?.crossed||pair?.disputed)&&cands.length===1){
        const c=cands[0], right=(c.label==='Left')===(pair.labels>0);
        const home=right?c.wrist[0]<midX-.16*ref:c.wrist[0]>midX+.16*ref;
        const matches=pair.winding&&palmWinding(c)===(right?pair.winding:-pair.winding);
        if(completePalm(c)&&(pair.disputed?home&&(!pair.winding||matches):matches)){
          singleSide=right?'R':'L';
        }else waitForPair=true;
      }
      const handPriority=!!recoveredLeft||!!singleSide||phone || lagPose || spreadPair;
      const cost = (c, side) => {
        let s = 0, n = 0;
        if (handPriority) {
          if(singleSide)return side===singleSide?0:1;
          if(recoveredLeft)return (c===recoveredLeft)===(side==='L')?0:1;
          const expected = S.phoneLabels && c.label ?
            (c.label==='Left') === (S.phoneLabels>0) ? 'R':'L' : null;
          const wrong = (side === 'R' ? 1 : -1) * (c.wrist[0]-midX)/ref;
          const continuing = recent(side);
          if (spreadPair) return wrong>0?1:0;
          // Fast vertical movement and skipped frames are common while
          // dancing. Preserve horizontal identity instead of rewarding
          // a jump to the other arm at exactly the same height.
          const prior=S[side].prev;
          const dx=continuing ? (c.wrist[0]-prior[0])/ref : 0;
          const dy=continuing ? (c.wrist[1]-prior[1])/ref : 0;
          const follow=continuing ? Math.min(.59,Math.hypot(dx,.64*dy))+
            .27*clamp((Math.abs(dx)-.15)/.46,0,1) : .29;
          const label=expected && expected!==side ? .30*clamp((c.score-.56)/.36,0,1) : 0;
          return follow + label + (continuing ? .12 : .65)*clamp(.5+wrong*2,0,1);
        }
        if (bodyOk) {
          const wi = side === 'L' ? 15 : 16, ei = side === 'L' ? 13 : 14;
          const pw = px(lm[wi]), v = vis(wi);
          // the pose wrist when it is believable, else how far the hand is from where the forearm leaves the elbow
          if (v >= 0.25) { s += d2(c.wrist, pw) / ref * (0.5 + 0.5 * v); n++; }
          else if (vis(ei) >= 0.4) { s += Math.max(0, d2(c.wrist, px(lm[ei])) / ref - 0.75) + 0.3; n++; }
          else { s += 0.6; n++; }
        } else { s += ((c.wrist[0] / W < 0.5) === (side === 'R') ? 0.2 : 0.7); n++; }      // no body: his right hand is on picture left
        const st = S[side];
        if (st.prev && tMs - st.prevT < gapOk) s += P.stickiness * Math.min(1.5, d2(c.wrist, st.prev) / ref);
        else s += P.stickiness * 0.35;
        const ls = labelSide(c.label);
        if (ls && ls !== side) s += P.labelWeight * labelTrust(c.label);
        return s;
      };
      // may this hand belong to this arm at all?
      const allowed = (c, side) => {
        if (waitForPair) return false;
        if (!bodyOk || handPriority) return true;
        const st = S[side];
        if (st.prev && tMs - st.prevT < gapOk && d2(c.wrist, st.prev) / ref < P.stickGate) return true;
        const wi = side === 'L' ? 15 : 16;
        if (vis(wi) >= 0.5 && d2(c.wrist, px(lm[wi])) / ref > P.wristGate) return false;
        return true;
      };
      const BIG = 99;
      const full = (c, side) => (allowed(c, side) ? cost(c, side) : BIG);
      if (cands.length === 1) {
        const c = cands[0], cl = full(c, 'L'), cr = full(c, 'R');
        const side = cl <= cr ? 'L' : 'R';
        if (Math.min(cl, cr) < P.matchMax + P.stickiness) assign[side] = c;
      } else if (cands.length >= 2) {
        let best = null;
        for (let a = 0; a < cands.length; a++) for (let b = 0; b < cands.length; b++) {
          if (a === b) continue;
          const total = Math.min(full(cands[a], 'L'), 3) + Math.min(full(cands[b], 'R'), 3);
          if (!best || total < best.total) best = { total, a, b };
        }
        if (full(cands[best.a], 'L') < P.matchMax + P.stickiness) assign.L = cands[best.a];
        if (full(cands[best.b], 'R') < P.matchMax + P.stickiness) assign.R = cands[best.b];
      }
      // Judge a crossing against the previous capture, before either arm
      // updates its history. Keep the pose visible for two-handed actions.
      if (nativeHands && (bodyOk || phone)) for (const side of ['L', 'R']) {
        const c = assign[side]; if (!c) continue;
        const other = side === 'L' ? 'R' : 'L', b = assign[other];
        const near = b ? d2(c.wrist, b.wrist) / ref < .53 :
          bodyOk && vis(15) > .38 && vis(16) > .38 && d2(px(lm[15]), px(lm[16])) / ref < .48;
        if (near) {
          const alt = full(c, other) - full(c, side) + (b ? full(b, side) - full(b, other) : 0);
          c.ambiguous = alt < (b ? .25 : .135);
        }
      }
      // learn what MediaPipe's label means from clear cases (a hand right at one pose wrist and far from the other)
      if (bodyOk && !lagPose) for (const side of ['L', 'R']) {
        const c = assign[side];
        if (!c || c.ambiguous || !c.label || !S.votes[c.label]) continue;
        const near = d2(c.wrist, px(lm[side === 'L' ? 15 : 16])) / ref, far = d2(c.wrist, px(lm[side === 'L' ? 16 : 15])) / ref;
        if (near < 0.3 && far > 0.7 && vis(side === 'L' ? 15 : 16) > 0.6) { const v = S.votes[c.label]; v[side] = Math.min(400, v[side] + 1); }
      }

      // ---------------------------------------------------------------- per side: hand shape, arm
      const sideOut = { L: { arm: null, hand: null }, R: { arm: null, hand: null } };
      for (const side of ['L', 'R']) {
        const st = S[side], o = sideOut[side];
        const reused = replay && bodyOk && st.cached?.at === handAt &&
          st.cached.width === W && st.cached.height === H ? st.cached : null;
        let c = reused ? reused.c : assign[side];
        if (nativeHands && (handRan || !bodyOk || tMs - S.handAt > 180)) st.cached = null;
        const si = side === 'L' ? 11 : 12, ei = side === 'L' ? 13 : 14, wi = side === 'L' ? 15 : 16;
        // A hand that appears from nothing must be there on two checks running before it is believed: the hand model
        // now and then reports a "hand" for a single frame (a shirt print, the other hand seen twice). A hand that was
        // just there needs no second look. "Running" is counted in runs of the hand model: the previous run, whenever
        // that was (4 checks a second on a busy PC are 250 ms apart), or within 120 ms as before at full rate.
        if (handRan) {
          const just = st.lastHandT != null && (handAt - st.lastHandT < P.confirmWithinMs || (st.lastHandRun === S.runN - 1 && handAt - st.lastHandT <= P.runGapMs));
          if (c) { st.streak = just ? st.streak + 1 : 1; st.lastHandT = handAt; st.lastHandRun = S.runN; }
          else if (st.lastHandT == null || handAt - st.lastHandT >= P.confirmWithinMs) st.streak = 0;
        }
        let needRuns = P.confirmFrames;
        if (c && c.edge) {
          // an edge hand is believed a run later, unless the pose model half sees this arm's wrist at it
          const near = bodyOk && vis(wi) >= P.edgeWristVis && d2(c.wrist, px(lm[wi])) <= P.edgeWrist * unit;
          if (!near) needRuns = P.edgeConfirm;
        }
        if (c && !reused && (st.outT == null || tMs - st.outT > gapOk) && st.streak < needRuns) { if (!c.ambiguous) { st.prev = c.wrist; st.prevT = tMs; } c = null; }
        if (reused) o.hand = reused.hand;
        else if (c) {
          st.outT = tMs; c.det.out = true;
          if (nativeHands && c.ambiguous) {
            // A meeting still has a reliable pair of points. Do not teach
            // either side the other hand's roll, grip or handedness.
            st.cand=null;st.candN=0;
            const old=st.known;
            if(old && handAt>=old.at && handAt-old.at<175 && !c.edge){
              o.hand={...old,conf:Math.min(old.conf,c.score),ambiguous:true};
            }
          } else {
            st.prev = c.wrist; st.prevT = tMs;
            const f = handFeatures(c.pts, c.world, side);
            const palm = norm(st.palm.filter(f.palm, handAt)), dir = norm(st.dir.filter(f.dir, handAt));
            const curl = f.curl.map((v, i) => clamp(st.curl[i].filter(v, handAt), 0, 1));
            const lab = c.edge ? null : labelOf(curl, f.thumbOut);      // V7: half a hand names no pose
            if (lab === st.pose) { st.cand = null; st.candN = 0; }
            else if (lab === st.cand) { if (++st.candN >= P.poseHoldFrames) { st.pose = lab; st.cand = null; st.candN = 0; } }
            else { st.cand = lab; st.candN = 1; }
            if (!c.edge || c.inside >= P.edgeShape) o.hand = { palm, dir, curl, pose: st.pose, conf: c.score, open: 1 - (curl[1] + curl[2] + curl[3] + curl[4]) / 4 };
            if (nativeHands && o.hand) {
              if (phone && c.approximate && f.weakRoll) o.hand.weakRoll = true;
              o.hand.thumbOut=Math.round(clamp(f.thumbOut,0,2)*1000)/1000;
              if(!c.edge&&c.score>=.62&&f.joints?.length===19&&f.joints.every(Number.isFinite)){
                // Bends 0..100 then four signed spread angles in units of .32°.
                // No landmarks leave this worker. Filter just once per exposure.
                st.joints??=f.joints.map((_,i)=>i<15?new OneEuro(3.4,3.5):new OneEuro(2.1,2.8));
                o.hand.joints=f.joints.map((x,i)=>Math.round(100*st.joints[i].filter(x,handAt)));
              }
            }
          }
          if (nativeHands && o.hand) {
            // Same world-distance ratio and clear margin as js/v9/hand-gestures.js.
            // A cropped or repeated hand can never be counted as a new whole hand.
            const dist = (u, v) => Math.hypot(u.x - v.x, u.y - v.y, u.z - v.z);
            const palmLength = dist(c.world[0], c.world[9]);
            const gap = palmLength > 1e-5 ? dist(c.world[4], c.world[8]) / palmLength : NaN;
            o.hand.at = Math.round(handAt * 10) / 10;
            o.hand.whole = !c.edge && !c.approximate && (!phone || framed || (scoreOnly && c.score>=.78)) && Number.isFinite(gap) && c.pts.every(p => inPic(p, 0.012));
            if (Number.isFinite(gap)) o.hand.gap = Math.round(gap * 1000) / 1000;
            // The finger that draws: fingertip, palm and wrist in an upright phone picture, on a 360 by 640 stage. An
            // avatar's arm cannot follow a finger in front of the face, so a spell is read here and only shown at the
            // avatar's own fingertip. Three places, never the other landmarks.
            if (phone && !c.ambiguous && H > W && W > 1) {
              const at = (...q) => q.reduce((a, i) => [a[0] + c.pts[i].x / q.length, a[1] + c.pts[i].y / q.length], [0, 0]);
              o.hand.pen = [at(8), at(0, 5, 9, 13, 17), at(0)].flatMap(([x, y]) => [Math.round((mirror ? 1 - x : x) * 3600) / 10, Math.round(y * 6400) / 10]);
            }
            // Cut by the side or the bottom, and what is seen of it points: the same rule as aimsAtEdge in
            // js/v9/hand-gestures.js. Only a drawn spell asks. Everything else still needs a whole hand.
            if (phone && framed && !o.hand.whole && !c.edge && !c.approximate && !c.ambiguous && c.score >= .62 && Number.isFinite(gap)) {
              const seen = c.pts.map(p => inPic(p, .004)), all = (a, n) => seen.slice(a, a + n).every(Boolean);
              const reach = (b) => dist(c.world[b], c.world[b + 3]) /
                ((dist(c.world[b], c.world[b + 1]) + dist(c.world[b + 1], c.world[b + 2]) + dist(c.world[b + 2], c.world[b + 3])) || 1e-6);
              const rest = [9, 13, 17].filter(b => all(b, 4)).map(reach);
              if (all(5, 4) && (seen[9] || seen[17]) && rest.length && reach(5) > .86 && Math.max(...rest) < .74 && (!all(3, 2) || gap >= .22)) o.hand.aim = true;
            }
            // Some phones send all image joints without metric coordinates.
            // Mark only evidence suitable for a projected Mochi pinch. It
            // cannot certify a 3D pose, fire a power or calibrate a hand.
            if (phone && c.approximate && !hw[c.k]?.length && !c.edge && !c.ambiguous &&
                c.score >= .82 && c.score <= 1 && c.pts.length === 21 &&
                (c.label === 'Left' || c.label === 'Right') &&
                (scoreOnly || framed && Math.abs(frame.at-handAt) <= 225) &&
                c.pts.every(p => inPic(p,.018) && Number.isFinite(p.x+p.y+p.z)) &&
                cands.length === hl.length && cands.every(other => other===c ||
                  other.label!==c.label && d2(c.wrist,other.wrist)>.55*phoneSpan)) {
              const length=d2(c.wrist,c.mid), across=d2(px(c.pts[5]),px(c.pts[17]));
              const straight=o.hand.curl.slice(2).every(bend => bend < .4);
              if (straight && length>.09*phoneSpan && length<.70*phoneSpan &&
                  across>.25*length && across<1.45*length && Number.isFinite(gap))
                o.hand.guest2d=true;
            }
            if (bodyOk || phone) {
              if (c.ambiguous) o.hand.ambiguous = true;
              else if (o.hand.whole && c.score >= .62) st.known=o.hand;
              if (bodyOk) st.cached = {at:handAt, width:W, height:H, c, hand:o.hand};
            }
          }
        } else {
          // A skipped hand check must not tear down the filter between two
          // real samples. A fresh empty detection still clears it immediately.
          if (!nativeHands || handRan || tMs - S.handAt > 250) {
            st.known=null; st.palm.reset(); st.dir.reset(); st.curl.forEach((x) => x.reset()); st.joints=null; st.pose = null; st.cand = null; st.candN = 0;
          }
          if (tMs - st.prevT > gapOk) st.prev = null;
        }
        if (phone && c && handRan && !c.ambiguous) {
          const sign = side === 'L' ? 1 : -1, span = armSpan;
          const sx = (fitted ? rest.x : phoneX) + sign*.5*span, sy = (fitted ? rest.y : phoneY) + .55*span;
          // Perspective from palm scale. Match the same projected bones
          // in both spaces so a turning palm does not look like a thrust.
          let depth = .34;
          if ((framed || steady) && !c.approximate && !c.edge) {
            let pixels = 0, metres = 0;
            // At the edges, a tipping palm changes apparent size even
            // with a planted wrist. Track the part of each bone's image
            // displacement correlated with its change in depth.
            let zz=0,xx=0,uu=0,xz=0,yz=0,uz=0,vz=0;
            for (const [i,j] of [[0,5],[0,9],[0,17],[5,17]]) {
              const x=c.world[i].x-c.world[j].x,y=c.world[i].y-c.world[j].y,z=c.world[i].z-c.world[j].z;
              const u=(c.pts[i].x-c.pts[j].x)*W,v=(c.pts[i].y-c.pts[j].y)*H;
              xx+=x*x+y*y;uu+=u*u+v*v;zz+=z*z;
              xz+=x*z;yz+=y*z;uz+=u*z;vz+=v*z;
              pixels += Math.hypot(u,v);
              metres += Math.hypot(x,y);
            }
            if (metres>.035 && pixels>4) {
              // BODY2: palm size against the face as it is NOW (his own depth), not the steady frame, so a lean that
              // carries the hand does not read as a push.
              const faceSpan = framed ? clamp(frame.width*2.32,.16*Math.min(W,H),1.6*Math.min(W,H)) : span;
              let ratio=pixels/metres;
              if(zz>.0004){
                // Project out that component in both spaces before
                // comparing lengths. Degenerate projections use the
                // original scale, as do small differences from it.
                const m=xx-(xz*xz+yz*yz)/zz,p=uu-(uz*uz+vz*vz)/zz;
                if(m>.0012&&p>16){
                  const dz=(c.world[5].z+c.world[9].z+c.world[17].z)/3-c.world[0].z;
                  // The knuckles can be closer than the wrist. Undo that
                  // offset with a typical phone focal length in pixels,
                  // bounded because the stream does not include intrinsics.
                  const wrist=1/(Math.sqrt(m/p)-dz/(.68*Math.max(W,H)));
                  if (wrist > 0 && Number.isFinite(wrist)) {
                    const confidence=clamp((zz-.0004)/.0016,0,1)*clamp((Math.abs(wrist/ratio-1)-.065)/.115,0,1);
                    ratio+=(wrist-ratio)*confidence;
                  }
                }
              }
              const scale = clamp(ratio*.34/faceSpan, .62, 3);
              depth = clamp(.34+1.16*(1-1/scale), .12, 1.12);
              st.zSeen = depth; st.zSeenT = handAt;
            }
          }
          // BODY2: a hand reaching toward the lens often touches the picture edge, where its size can't be read. It used
          // to snap back to the resting depth (.34) there: the reach jerked backwards just before a Mochi pick-up. Hold
          // the last measured depth for a moment, easing toward rest.
          else if (P.phoneSteady && st.zSeen != null && Number.isFinite(handAt - st.zSeenT) && handAt >= st.zSeenT && handAt - st.zSeenT < 900) {
            depth = clamp(.34 + (st.zSeen - .34) * (1 - (handAt - st.zSeenT) / 900), .12, 1.12);   // the same range as a measured depth
          }
          const x = clamp((c.wrist[0]-sx)/span,-1.58,1.58);
          const y = clamp((sy-c.wrist[1])/span,-1.58,1.58);
          const src = c.edge ? 'edge' : 'hand';
          const w = st.wrist.filter([x,y,0],handAt);
          const z = st.wz.filter(depth,handAt);
          st.wristSrc = src; st.armT = handAt; st.armPx = c.wrist;
          st.evT = handAt; st.lastWrist = w;
          // The avatar's own two-bone solver chooses an outward elbow
          // pole and respects its real limb lengths, reach and head limits.
          o.arm = {wrist:[w[0],w[1],z],shoulder:[sign*.5,0],elbow:null,src,
            conf:c.edge ? c.score*.6 : c.score};
          continue;
        }
        // no body (not seen, or collapsed): no arm, and nothing of an arm carries over to when it is back
        if (!bodyOk) { st.wrist.reset(); st.wz.reset(); st.elbow.reset(); st.wristSrc = null; st.supStreak = 0; st.armT = null; st.evT = null; continue; }
        const sh = side === 'L' ? sL : sR;
        // the wrist: from the hand when one is matched (precise), else from the pose when it is clearly in the picture
        let wp = null, src = null, conf = 0, measuredWrist = false;
        if (c && c.edge) {
          // V7: an edge hand. Where the pose model clearly sees this wrist inside the picture, at the hand, that is the
          // better place (as before this round: `pose`); else the hand model's own guess for a wrist that is outside
          // the picture, kept close to the edge
          const p = lm[wi], pw = px(p), lim = P.edgeOut * unit;
          if (vis(wi) >= P.wristVis && inPic(p, P.edge) && d2(c.wrist, pw) <= P.edgeWrist * unit) { wp = pw; src = 'pose'; conf = vis(wi) * 0.6; }
          else { wp = [clamp(c.wrist[0], RG[0] * W - lim, RG[2] * W + lim), Math.min(c.wrist[1], RG[3] * H + lim)]; src = 'edge'; conf = c.score * 0.6; }
          if (!reused) st.evT = tMs;
        } else if (c) {
          const tied=c.ambiguous && vis(wi)>=P.wristVis && inPic(lm[wi], P.edge) && d2(px(lm[wi]),c.wrist)<.4*unit;
          wp=tied ? px(lm[wi]) : c.wrist;
          src='hand';conf=c.score;if(!reused && !c.ambiguous)st.evT=tMs;
        }
        else {
          // No hand matched to this arm. The pose model's wrist may stand in for it (his raised fist half out of the
          // picture, a hand too blurred to match), but never on its own word: with his hands in his lap it still
          // reports wrists in front of his chest at 0.8 and more, jumping about (that raised a ghost arm while he only
          // talked). So the hand model must see a hand AT this wrist, on two runs running for an arm that is not up
          // yet. A detection that could not be used as this arm's hand (too few points inside the picture) counts;
          // the other arm's hand does not. Without one, the wrist may only carry a live arm on, while it moves on
          // smoothly from where the arm was.
          const p = lm[wi], pw = px(p);
          const sure = vis(wi) >= P.wristVis && inPic(p, P.edge);
          let sup = false;
          if (sure && handRan) {
            const other = assign[side === 'L' ? 'R' : 'L'], reach = P.poseSupport * unit;
            for (const d of dets) {
              let owner = d.cand;
              while (owner && owner.drop) owner = owner.twinOf;
              if (owner && owner === other) continue;
              let near = false;
              for (const q of d.pts) if (Math.hypot(q.x * W - pw[0], q.y * H - pw[1]) <= reach) { near = true; break; }
              if (near) { sup = true; break; }
            }
          }
          if (handRan) {
            const just = handAt - st.lastSupT < P.confirmWithinMs || (st.lastSupRun === S.runN - 1 && handAt - st.lastSupT <= P.runGapMs);
            if (sup) { st.supStreak = just ? st.supStreak + 1 : 1; st.lastSupT = handAt; st.lastSupRun = S.runN; }
            else if (handAt - st.lastSupT >= P.confirmWithinMs) st.supStreak = 0;
          }
          const live = st.armT != null && tMs - st.armT <= gapOk;
          const evid = sup && (live || st.supStreak >= P.confirmFrames);
          const carry = !evid && live && st.evT != null && tMs - st.evT <= P.poseCarryMs
            && d2(pw, st.armPx) / unit <= P.poseJump[0] + P.poseJump[1] * (tMs - st.armT) / 1000;
          // At dancing distance a palm can be only a few pixels wide. A
          // floor-locked, visible shoulder–elbow–wrist chain is enough to
          // move an arm and its silk. It never supplies fingers or powers.
          const chain = nativeHands && input.fullBodyScale>0 && vis(si)>.72 &&
            inPic(p,P.edge) && inPic(lm[ei],.012) &&
            d2(px(lm[ei]),pw)<1.32*unit && d2(px(lm[ei]),sh)<1.35*unit &&
            Number.isFinite(input.poseAt) && Math.abs(tMs-input.poseAt)<160;
          measuredWrist = chain && vis(wi)>.56 && vis(ei)>.44;
          // An arm passing behind the other can lose confidence briefly.
          // Follow only a continuous wrist, with no renewed contact time.
          const passing = chain && carry && tMs-st.evT<235 && vis(wi)>.42 && vis(ei)>.31;
          if (measuredWrist || passing || (sure && (evid || carry))) {
            wp = pw; src = 'pose'; conf = vis(wi)*(measuredWrist ? .91 : .6);
            if (evid || measuredWrist) st.evT = tMs;
          }
          // V7: no hand model evidence at all, but the pose model half sees this wrist in the bottom band of the picture
          // (his hand is just under it), check after check, moving smoothly: an edge arm
          if (!wp && P.edgeHands) {
            const yb = RG[3], inBand = p.y >= yb - P.edgePoseBand[0] * rh && p.y <= yb + P.edgePoseBand[1] * rh && p.x >= RG[0] && p.x <= RG[2];
            const ok = inBand && vis(wi) >= P.edgePoseVis;
            const gapMax = Math.max(P.edgePoseGapMs, 2.5 * dtB);
            const smoothOk = st.epPx == null || d2(pw, st.epPx) / unit <= P.poseJump[0] + P.poseJump[1] * (tMs - st.epT) / 1000;
            if (ok && smoothOk && tMs - st.epT <= gapMax) st.epN++;
            else st.epN = ok ? 1 : 0;
            if (ok) { st.epT = tMs; st.epPx = pw; } else if (tMs - st.epT > gapMax) st.epPx = null;
            if (ok && st.epN >= P.edgePoseFrames) { const lim = P.edgeOut * unit; wp = [pw[0], Math.min(pw[1], RG[3] * H + lim)]; src = 'edge'; conf = vis(wi) * 0.4; }
          } else st.epN = 0;
        }
        if (wp) { st.armT = tMs; st.armPx = wp; }
        if (!wp) { st.wrist.reset(); st.wz.reset(); st.elbow.reset(); st.wristSrc = null; continue; }
        // depth: the pose model's own guess, and (with a hand) how big the hand looks against how big the shoulders look
        let z = 0, zn = 0;
        const detached=handPriority && c && d2(c.wrist,px(lm[wi]))>.48*unit;
        const handDepth=c && !c.ambiguous ? P.handDepth : 0;
        if (!detached && wl && wl[wi] && wl[si]) { z += (1-handDepth)*(-(wl[wi].z-wl[si].z)/swWorld); zn += 1-handDepth; }
        if (handDepth) {
          let a = 0, b = 0;
          for (const [i, j] of [[0, 5], [0, 17], [5, 17], [0, 9], [9, 13], [5, 9]]) {
            a += d2(px(c.pts[i]), px(c.pts[j]));
            b += Math.hypot(c.world[i].x - c.world[j].x, c.world[i].y - c.world[j].y);
          }
          const rho = (a / (b || 1e-6)) / (unit / swWorld) * P.handScale;       // > 1 = the hand is nearer than the shoulders
          const zh = P.camDist * (1 - 1 / clamp(rho, 0.5, 4));
          o.rho = rho;
          z += P.handDepth * zh; zn += P.handDepth;
        }
        z = clamp(zn ? z / zn : 0, P.zRange[0], P.zRange[1]);
        if (st.wristSrc !== src) { st.wrist = new Euro3(src === 'hand' ? P.fWristHand[0] : P.fWristPose[0], src === 'hand' ? P.fWristHand[1] : src === 'edge' ? 1.5 : P.fWristPose[1]); if (st.wristSrc && st.lastWrist) st.wrist.filter(st.lastWrist, tMs - dt * 1000); st.wristSrc = src; }
        const wxy = st.wrist.filter([(wp[0] - sh[0]) / unit, -(wp[1] - sh[1]) / unit, 0], tMs);
        const wz = st.wz.filter(z, tMs);
        st.lastWrist = [wxy[0], wxy[1], 0];
        let elbow = null;
        const pe = lm[ei];
        if (!detached && vis(ei) >= P.elbowVis && inPic(pe, P.elbowEdge)) {
          const e = px(pe);
          const ez = wl && wl[ei] && wl[si] ? clamp(-(wl[ei].z - wl[si].z) / swWorld, -1, 1.2) : 0;
          elbow = st.elbow.filter([(e[0] - sh[0]) / unit, -(e[1] - sh[1]) / unit, ez], tMs);
        } else st.elbow.reset();
        o.arm = { wrist: [wxy[0], wxy[1], wz], elbow, conf, src };
        if (measuredWrist) o.arm.poseAt=Math.round(input.poseAt*10)/10;
        if (shoulder) {
          const sign = side === 'L' ? 1 : -1;
          o.arm.shoulder = [sign * shoulder[0], sign * shoulder[1]];
        }
      }

      // ---------------------------------------------------------------- torso
      let body = null;
      if (bodyOk) {
        // picture left / right in the UN-mirrored picture: his right shoulder (12) is on picture left
        const mid = [(sL[0] + sR[0]) / 2, (sL[1] + sR[1]) / 2];
        const tilt = clamp(S.tilt.filter(tiltRaw - S.bTilt.update(tiltRaw, dt), tMs), -P.tiltLimit, P.tiltLimit);
        const twist = clamp(S.twist.filter(twistRaw - S.bTwist.update(twistRaw, dt), tMs), -P.twistLimit, P.twistLimit);
        // lean x: how far the middle of the shoulders has moved IN THE PICTURE from its resting place, in shoulder
        // widths (resting place kept in picture units: coming closer to the camera alone is not a sideways lean)
        const midN = mid[0] / W;
        const leanX = clamp(S.leanX.filter((midN - S.bMid.update(midN, dt)) * W / unit, tMs), -P.leanLimit, P.leanLimit);
        const ub = S.bUnit.update(unit, dt);
        const leanZ = S.leanZ.filter(clamp(P.camDist * (1 - ub / unit), -0.8, 0.8), tMs);
        // head: ears when both are seen
        let head = null, earY = null;
        if (vis(7) >= 0.5 && vis(8) >= 0.5) {
          const eL = px(lm[7]), eR = px(lm[8]);
          const wNow = d2(eL, eR) / unit * 1.12, wb = S.bHeadW.update(wNow, dt);
          head = S.head.filter([((eL[0] + eR[0]) / 2 - mid[0]) / unit, -((eL[1] + eR[1]) / 2 - mid[1]) / unit, Math.max(wNow, wb * 0.85)], tMs);
          earY = (eL[1] + eR[1]) / 2;
        } else S.head.reset();
        // shrug: the shoulder comes UP in the picture AND closer to the ears. Both must agree, so a nod (ears down,
        // shoulders where they were) or sitting up (everything up together) is not a shrug.
        const shrug = { L: 0, R: 0 };
        for (const side of ['L', 'R']) {
          const st = S[side];
          const sy = (side === 'L' ? sL : sR)[1] / unit;                // lower in the picture = larger
          const rest = st.shrugPic.update(sy, dt);
          if (earY == null) { st.shrug.reset(); continue; }
          const d = sy - earY / unit;                                   // ear to shoulder height
          const base = st.shrugBase.update(d, dt);
          const cue = Math.min(base - d, rest - sy);
          shrug[side] = clamp(st.shrug.filter(clamp((cue - P.shrugDead) / P.shrugFull, 0, 1), tMs), 0, 1);
        }
        body = { tilt, twist, lean: [leanX, leanZ], shrug: [shrug.R, shrug.L], arms: { l: sideOut.R.arm, r: sideOut.L.arm }, head, sw: unit / W };
      } else if (phone && (sideOut.R.arm || sideOut.L.arm)) {
        const reach = a => a ? .27*clamp((a.wrist[1]-.08)/.76,0,1) : 0;
        body = { tilt:0,twist:0,lean:[0,0],shrug:[reach(sideOut.R.arm),reach(sideOut.L.arm)],
          arms:{l:sideOut.R.arm,r:sideOut.L.arm},sw:armSpan/W,
          head:framed ? (steady ? [(frame.x-phoneX)/phoneSpan,(phoneY+.55*phoneSpan-frame.y)/phoneSpan,clamp(frame.width/phoneSpan,.29,.61)] :
            [0,.55,clamp(frame.width/phoneSpan,.29,.61)]) : null,
          ...(calibrated ? { fittedArms:true } : null) };
      }
      // ---------------------------------------------------------------- a hand over the lower face (for the face side)
      // Any detection that passed as a hand counts, also one refused as an arm driver (a second copy of one hand, a
      // hand half out of the picture); one that is not an arm's confirmed hand must show on two runs running
      // (a single-frame ghost must not freeze his face).
      if (handRan) {
        let over = false, sureNow = false;
        if (face) for (const d of dets) if (onFace(d.pts, P.overFace) >= P.overFaceMin) { over = true; if (d.out) sureNow = true; }
        const just = handAt - S.ofT < P.confirmWithinMs || (S.ofRun === S.runN - 1 && handAt - S.ofT <= P.runGapMs);
        if (over) { S.ofStreak = just ? S.ofStreak + 1 : 1; S.ofT = handAt; S.ofRun = S.runN; }
        else if (handAt - S.ofT >= P.confirmWithinMs) S.ofStreak = 0;
        S.over = over && (sureNow || S.ofStreak >= P.confirmFrames);
        S.overT = handAt;
      } else if (tMs - S.overT > (nativeHands ? 180 : gapOk)) S.over = false;          // the hand model was not run: its last word stands for a moment
      const hands = { l: sideOut.R.hand, r: sideOut.L.hand, overFace: S.over };
      if (nativeHands) hands.observedAt = Math.abs(tMs - S.handAt) <= 180 ? Math.round(S.handAt * 10) / 10 : null;
      debug.unit = unit; debug.cands = cands.length; debug.dets = dets.length; debug.assign = { L: assign.L ? assign.L.k : null, R: assign.R ? assign.R.k : null }; debug.votes = S.votes;
      debug.rho = { L: sideOut.L.rho, R: sideOut.R.rho }; debug.collapsed = S.collapsed; debug.dtAvg = dtB;
      // BODY2: the "Natural body" switch off (tracker window) also tells the avatar to use the old rest and lift
      if (body && P.phoneSteady === false) body.nat = false;
      if (!mirror) return { body, hands };
      // ---------------------------------------------------------------- the mirror, once
      const fx = (v) => (v ? [-v[0], v[1], v[2]] : v);
      const fa = (a) => (a ? { wrist: fx(a.wrist), elbow: fx(a.elbow), conf: a.conf, src: a.src,
        ...(a.shoulder ? { shoulder: [-a.shoulder[0], a.shoulder[1]] } : null),
        ...(Number.isFinite(a.poseAt) ? {poseAt:a.poseAt} : null) } : null);
      const fh = (h) => (h ? Object.assign({}, h, { palm: fx(h.palm), dir: fx(h.dir) }) : null);
      return {
        body: body && { tilt: -body.tilt, twist: -body.twist, lean: [-body.lean[0], body.lean[1]], shrug: [body.shrug[1], body.shrug[0]], arms: { l: fa(body.arms.r), r: fa(body.arms.l) }, head: body.head && [-body.head[0], body.head[1], body.head[2]], sw: body.sw, ...(body.fittedArms ? { fittedArms:true } : null), ...(body.nat === false ? { nat: false } : null) },
        hands: { ...hands, l: fh(hands.r), r: fh(hands.l), overFace: hands.overFace },
      };
    }

    return { process, reset, resetDistance, setMirror(v) { if (mirror!==!!v) S.phonePair=null; mirror = !!v; },
      setNativeHands(v) {
        if (nativeHands === (v === true)) return;
        S.phonePair=null;
        nativeHands = v === true; S.handAt = -Infinity; S.L.cached = S.R.cached = S.L.known = S.R.known = null;
        S.L.joints=S.R.joints=null; S.shoulder.reset();
      },
      get mirror() { return mirror; }, params: P, debug };
  }

  /** One frame of tmp/raw/<clip>.json -> the shape MediaPipe returns. */
  function fromRaw(frame) {
    const un = (flat, n) => { const out = []; for (let i = 0; i + n <= flat.length; i += n) out.push(n === 4 ? { x: flat[i], y: flat[i + 1], z: flat[i + 2], visibility: flat[i + 3] } : { x: flat[i], y: flat[i + 1], z: flat[i + 2] }); return out; };
    const pose = frame && frame.pose ? { landmarks: [un(frame.pose.lm, 4)], worldLandmarks: frame.pose.world ? [un(frame.pose.world, 4)] : [] } : null;
    const hs = frame && frame.hands || [];
    const hands = { landmarks: hs.map((h) => un(h.lm, 3)), worldLandmarks: hs.map((h) => (h.world ? un(h.world, 3) : [])), handedness: hs.map((h) => [{ categoryName: h.handed, score: h.score == null ? 0.5 : h.score }]) };
    return { pose, hands };
  }

  return { create, fromRaw, DEFAULTS, OneEuro };
});
