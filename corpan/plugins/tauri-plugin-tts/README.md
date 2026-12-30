# tauri-plugin-tts

Text-to-speech for Corpán, through the device's own voices: `AVSpeechSynthesizer` on iOS and `TextToSpeech` on Android. It started as [httpjamesm/tauri-plugin-tts](https://github.com/httpjamesm/tauri-plugin-tts) and has diverged; the app depends on it by path.

It speaks and stops, lists voices, renders speech to a buffer, and on Android reports the state of the speech engine and helps repair it. The commands are in `src/commands.rs`. A command also has to be listed in `src/lib.rs` and allowed in `permissions/default.toml`.

- **iOS.** The best voices ("Enhanced", "Premium") are downloads the user makes in the system settings. Speech plays through the silent switch.
- **Android.** `AndroidManifest.xml` must declare the `android.intent.action.TTS_SERVICE` intent under `<queries>`, or no engine is found.
- **Desktop.** Rendering to a buffer is not supported.

Packs do not call this plugin. They use the host API (`speak`, `listVoices`, `synthesizeToBuffer`) in `corpan-app/src/contentPacks/hostApi.ts`.
