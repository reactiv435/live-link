# Your Android phone as your show camera (LIVE Link 2.6.0 + RV Tracker)

Your phone becomes your stream camera AND your face and hand tracker for the VTuber, over its USB cable.
Works with Android phones (Samsung and others): Android 10 or newer, a 64-bit phone (every phone from the last
few years). **iPhone, or no phone: nothing changes.** Keep your camera exactly as it is today.

## 1. Install the RV Tracker app (once)
On your phone, open the LIVE Link download page and tap **RV Tracker for Android (APK)**. Open the file. Android asks
to allow installs from your browser: tap **Settings**, switch **Allow from this source** on, go back, tap **Install**.
(If you had an earlier test version of RV Tracker, uninstall it first.)

## 2. Allow USB debugging (once)
This lets LIVE Link talk to the app over the cable.
- **Settings > About phone > Software information**, tap **Build number** 7 times ("Developer mode has been turned on").
- **Settings > Developer options**, switch **USB debugging** on.

## 3. Plug in and switch it on (every show)
1. Charge the phone, take it **out of its case**, and plug it into the PC with its **own data cable**, straight into
   the PC (not a hub).
2. Open **RV Tracker** on the phone.
3. In **LIVE Link**, on the **Phone camera** card, press **Use phone**.
4. The phone asks **"Allow USB debugging?"**: tick **Always allow from this computer**, tap **Allow**.
The card then says *Phone connected: camera 30 a second, face 30, hands 30...*

## 4. Add "Phone Camera" to OBS (once)
1. In LIVE Link press **Open VTuber**. The Phone camera card shows the camera's address: press **Copy**.
2. In OBS, in your show scene: **Sources > + > Browser**, name it **Phone Camera**. Paste the address as the **URL**,
   **Width 1080, Height 1920**. Leave the other boxes as they are. OK.
3. Size and place it exactly like your old camera (right-click your old camera > **Transform > Copy Transform**, then
   right-click Phone Camera > **Transform > Paste Transform**).
4. Select both, right-click > **Group Selected Items**. Inside the group, **Phone Camera above** your old camera, and
   both eyes open.

## 5. If something goes wrong (the fallback)
- **The picture freezes or the phone gets hot:** in OBS click the **eye** of **Phone Camera** to hide it. Your old
  camera shows. On the phone, close RV Tracker and open your old camera app. The VTuber goes back to your old camera
  by itself within a second.
- **The card says "No phone found":** use the phone's own cable (many cables only charge), straight into the PC, and
  unlock the phone.
- **The card says "Tap Allow on the phone":** do step 3.4.
- **"The phone is getting hot":** out of its case, a small fan on it, full charge before the show. The app lowers the
  picture to 720p by itself if it has to.
- To stop using the phone: press **Stop phone** on the card.

*Mac: LIVE Link uses Android's own phone tool, adb, which a Mac must have installed once
(`brew install android-platform-tools` in Terminal). Windows needs nothing extra.*
