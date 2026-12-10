# First test with the real phone (one page)

Who does what: **Ryan** does the steps on the phone (marked PHONE). The **main session** types the PC commands
(marked PC). About 10 minutes. Nothing here touches LIVE Link, OBS or TikTok LIVE Studio: they can stay as they are.

Before you start: close the DroidCam app on the phone (two apps cannot hold the camera). Use the cable that came with
the phone, in a USB port on the PC itself (not a hub).

## A. One time on the phone (PHONE, 2 minutes)

1. Settings > About phone > Software information. Tap **Build number** 7 times. Enter your PIN.
   It says "Developer mode has been turned on".
2. Settings > Developer options (now at the bottom of Settings). Turn on **USB debugging**. Tap OK.
3. Plug the phone into the PC. Unlock the phone.
4. A box asks "Allow USB debugging?". Tick **Always allow from this computer**, then tap **Allow**.
   (No box? Pull the cable out and plug it in again with the phone unlocked.)

## B. Install the app (PC, main session)

```
D:/dev/android/sdk/platform-tools/adb.exe devices
```
Must show one line ending in `device`. `unauthorized` = step A4 was not done. Nothing listed = cable or port.

```
D:/dev/android/sdk/platform-tools/adb.exe install -r D:/claude-cache/rv-phone-tracker/app/build/outputs/apk/debug/app-debug.apk
```
Must end with `Success`. (PHONE: if Play Protect asks, tap **Install anyway**.)

## C. Start the app (PHONE, 1 minute)

5. Open **RV Tracker**. Allow the camera. Allow notifications.
6. Leave it on **USB**. Tap **START**. Stand the phone up with its back camera facing you, plugged in.

## D. Run the probe (PC, main session)

```
D:/dev/android/sdk/platform-tools/adb.exe forward tcp:8795 tcp:8795
D:/dev/android/sdk/platform-tools/adb.exe forward tcp:8796 tcp:8796
node D:/claude-cache/rv-phone-tracker/pc/probe.mjs
```
Let it run for 2 minutes. Good looks like this, once a second:

| Number | Good | Tell us if |
|---|---|---|
| camera | 60 a second | 30 or less (the phone did not offer 60) |
| face, hands | 55 to 60 a second with your face and both hands in view | under 40 |
| video | 60 a second, about 12 Mb/s | 0 (the encoder did not start) |
| delay (capture to PC) | under 40 ms | over 80 ms |
| phone heat | "thermal 0" or 1, under 42 C | thermal 2 or more inside 2 minutes |

Stop the probe with Ctrl+C.

## E. What we write down

- The HELLO line (phone model, app version, camera size and rate).
- The five numbers above after 2 minutes, and again after 10 minutes if there is time (heat).
- Hands: hold up one hand, then two. The probe line must say `(1 hands)` then `(2 hands)`.
- Anything the app shows in red.
- Not checked by the probe: which hand is left and which is right. That is checked later on the Mask itself
  (PHONE-LINK.md, "Left and right").

## F. After the probe passes (not today's test)

The LIVE Link build with the **Phone camera** card is on the branch `dec9-phone` and is not released. When it is, the
whole of B to D becomes: plug the phone in, open RV Tracker, press **Use phone** in LIVE Link.

To undo everything: on the phone, long-press RV Tracker > Uninstall; Settings > Developer options > off.
