# PHONE LINK: the PC side (Dec 9 2026, branches `dec9-phone`, not merged, not released)

The host's phone (RV Tracker app, `D:/claude-cache/rv-phone-tracker`, protocol v1) is the show's camera and tracker.

```
phone :8795 TRACK, :8796 VIDEO
  -> adb forward -> LIVE Link main process: src/core/phone-link.js   (decodes nothing)
  -> VtuberHost.phone(ch, buf): child.post({ t: 'phone', ch, buf })  (the VTuber's own process inside LIVE Link)
  -> vtuber: livelink-host.js -> one-click.js -> phone-relay.js
       ws /phone        -> tracking/phone-hub.js (in the tracker's hub worker) -> worker-face.js { t: 'result' } -> perf
       ws /phone-video  -> phone-cam.html (OBS Browser Source, WebCodecs)
```

## Files

| Repo | File | What |
|---|---|---|
| LIVE Link | `src/core/phone-link.js` | adb (`devices`, `forward` only), the two sockets, reconnect (0.5 to 3 s), 3 s quiet watchdog, PING twice a second, clock map, relay form, the card's words |
| LIVE Link | `src/main.js`, `preload.js`, `ui/*` | the **Phone camera** card (`phone:get`, `phone:toggle`, saved as `phoneOn`; `phone:copy-obs` = the OBS helper's Copy button); `?demo=phone`, `phone-hot`, `phone-allow`, `phone-off` |
| LIVE Link | `test/fake-phone.js` | a phone that is not there: protocol v1, synthetic face (MediaPipe's canonical mesh) + hands, any H.264 file |
| VTuber | `phone-relay.js` | `/phone` (own page only) and `/phone-video` (join at a key frame; a page 6 MB behind is cut and rejoins) |
| VTuber | `tracking/lib/phone-source.js` | the phone's FACE / HANDS back into FaceLandmarker's result shape and the tracker's packed hands |
| VTuber | `tracking/phone-hub.js` + the last line of `worker-hub.js` | the source switch |
| VTuber | `tracking/worker-face.js` | takes a ready result: same face-signal, same Mask raw path, no model run |
| VTuber | `phone-cam.html`, `js/phone-cam.js` | the camera picture for OBS (`?stats=1`, `?fit=cover`, `?turn=`, `?mirror=1`) |
| VTuber | `tools/phone-e2e.mjs`, `tools/phone-previews.mjs` | the measurement and the preview frames (heavy: slot) |

## Relay form (PC only)

`u8 type` (the phone's own), `f64 at` (capture time on this PC, ms epoch on the wall clock `Date.now()`, 0 = none),
then the phone's payload untouched. The wall clock is used because every process on the PC shares it; the tracker's hub
turns it into its own clock (largest `Date.now() - epoch()` seen in 10 s).

## The source switch

While a FACE message arrived in the last 700 ms the phone is the source: camera pictures are closed at the hub's door,
so no PC model runs. FACE goes to the face worker as a result; HANDS go through body-signal (no pose: the phone runs
none), the v1 hands message and `v8-hands` (SMOOTH HANDS applies as with the PC's hands) on every message. 700 ms of
silence or a BYE: the webcam / OBS-window path runs again as before. `tracker.html?phone=0` switches it all off. With
no phone ever heard, the hub's messages are the same to the byte (tests/v9-hands2.test.js H1).

## Measured

Fake phone, 60 a second, 20 s, this PC (headless Chrome, GPU), Dec 9. Delay from the capture stamp:

| Stop | Middle | 19 of 20 under |
|---|---|---|
| LIVE Link (socket + clock map) | 0.0 ms | 0.5 ms |
| face result in the tracker | 2.1 ms | 2.5 ms |
| `perf` sent to the avatar | 2.1 ms | 3.1 ms |
| `perf` on the relay (as avatar.html gets it) | 1.6 ms | 2.8 ms |
| video decoded (WebCodecs, hardware) | 1.9 ms | 3.0 ms |
| video drawn (next refresh; headless draws 30 a second) | 12.2 ms | 20.5 ms |

60 `perf` a second, hands in every one; 0 decode errors. Phone gone: PC path again after 211 ms. Phone back: 540 ms.

Real phone (S26 Ultra, app 0.1.0, USB), 15 s through `phone-link.js` + the VTuber's decoders, numbers only: every FACE
and HANDS message decoded; capture to PC 125 ms middle, 143 ms 19 of 20; the phone's own latency field 122 ms; video
1920 x 1080, turned 90, `avc1.64002a`. **So the delay is on the phone (about 120 ms), the PC adds about 2 ms.**

## Open points

1. **Phone delay 115 to 125 ms.** The face and hand models run one after the other on the phone. In the app: run them
   side by side, or hands first, and send each as it is ready (the PC already takes FACE and HANDS on their own).
   *App 0.2.0 (Dec 9, built, not yet on the phone):* each model has its own feeding thread, hands first; STATUS now
   splits the delay (`camMs` sensor to app, `prepMs`, `faceMs`, `handMs`, `sendMs` capture to sent) and
   `config({ delegate: 'gpu' | 'cpu' | 'split' })` moves the models without a rebuild. Measure on the phone: if `camMs`
   is most of it, the models were never the cause.
2. **Video stamps are on the phone's other clock** (monotonic; HELLO says boottime; 1.93 h apart on the first run).
   `phone-link.js` reads both clocks from PONG and uses the one that lands within 5 s of now. Tested with the fake
   phone only: the real one was unplugged before the re-run. The app should stamp video on the sensor clock.
   *App 0.1.0 commit 7f4d350 and 0.2.0:* it does (video stamp + boottime minus monotonic when the sensor clock is
   boottime, nothing added when it is monotonic). The phone proves it itself: STATUS `videoClockMs` (about 0 = one
   clock). On the PC the sign is the log NOT saying "stamps are on the phone's other clock"; the fallback stays.
3. **Left and right.** The hands carry MediaPipe's label for the un-mirrored picture, exactly what the PC's hand model
   says for the same picture, so everything after it behaves as today. PROTOCOL.md also has the sentence "the PC flips
   the label"; that is NOT done. Check on the Mask with the real phone: raise the right hand. If the sides are swapped,
   the one place is `decodeHands` in `tracking/lib/phone-source.js`.
4. **The desktop-shortcut VTuber is not covered**: only the VTuber opened from LIVE Link gets the phone.
5. **OBS address of the camera page**: `http://127.0.0.1:<the VTuber's place>/phone-cam.html`, 1080 x 1920. The place
   is the one LIVE Link's log names ("VTuber: running on this computer (place N)").
   *Dec 9:* the **Phone camera** card now has an **OBS** helper (`phoneObs` in `phone-link.js`): the exact address with
   the VTuber's real place, a **Copy** button and one line ("In OBS, once: Sources, +, Browser. Paste this as the URL,
   width 1080, height 1920."). It shows while the phone is switched on; before the VTuber is open it says to press
   Open VTuber. It only shows an address: LIVE Link does not connect to OBS and does not read or write OBS's files.
   The host pastes it once. (The place is 8791 in a normal show; on 8792 to 8795 the line warns that the address can
   change. Note: the VTuber's last spare place, 8795, is also the phone's tracking port on this PC.)
6. No pose from the phone: arms and shoulders rest while it is the source; face and hands are live.
7. `tests/v9-hands2.test.js` pins which files may change: two lists were extended (the fixes lane edits the same test:
   expect a small conflict there on merge). Merge note for `worker-hub.js`: the phone is one `importScripts` line at the
   very end; keep it last.
8. Wi-Fi pairing is in `phone-link.js` (`auth`), tested with the fake phone, with no button on the card yet.
