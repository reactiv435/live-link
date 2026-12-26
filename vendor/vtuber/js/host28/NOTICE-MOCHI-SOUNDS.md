# LIVE Link private audio

The files in `assets/sfx` play from the desktop. Playback uses pre-rendered audio and needs no speech service, host microphone or speaker model.

- `mochi-chat1.mp3` through `mochi-chat10.mp3` and `mochi-pick1.mp3` and `mochi-pick2.mp3` use original invented chatter rendered locally with [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M) using the [ONNX conversion](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231). The voice combinations used af_heart, af_bella, af_sky and am_michael. The models and voice vectors remain outside the app.
- `mochi-squeeze.mp3` uses synthesized sounds. `mochi-cheer.mp3` and `mochi-gold.mp3` mix short pitched character calls with the existing applause and crowd-cheer effects. Carry the source effects' distribution terms forward when preparing a release.
- `costumepop.mp3` is an original stereo synthesis of air pressure, a short horn and a sliding balloon whistle. Its SHA-256 is `1f62e2b8e0d82873a8dd8448122634c71e998e87d15209e7c796d9994dc3048a`. The file plays on the costume release. The host arms the sound separately and the Pads fader sets the gain.
- Private source masters and mixes are in the project’s `work/saturday` folder. The relevant sources are `mochi-sound.py`, `vocal-data.py`, `chatter.py`, `cast-mix.py`, `costume-pop.py` and `peaks.cjs`. The final balloon asset uses 48 kHz stereo at 192 kbps with a 4 dB reduction.

When a source changes, refresh the appropriate approved audio digest in the private desktop loader and the waveform file for the pads. Keep the opt-in and independent mute checks in place.

