# Third-party parts

The code in this repository is under the [MIT licence](LICENSE).

The installers also contain the parts below. One of them, espeak-ng, is under GPL 3.0, so **the ready-made installers as a whole are distributed under GPL 3.0 or later**. This repository is their complete corresponding source, together with the sources linked here.

| Part | What it does | Licence |
| --- | --- | --- |
| [Electron and Chromium](https://github.com/electron/electron) | App shell | MIT and others, listed in `LICENSES.chromium.html` |
| [sherpa-onnx 1.13.8](https://github.com/k2-fsa/sherpa-onnx/tree/v1.13.8) | Speech engine | Apache 2.0 |
| [espeak-ng](https://github.com/espeak-ng/espeak-ng), inside sherpa-onnx, and the part of its data for English, Italian and Albanian in `app/voice/mike/sounds`, unchanged | Pronunciation | GPL 3.0 or later |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | Runs the speech models and his own brain | MIT |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) by Google | The engine behind his eyes | Apache 2.0 |
| [PP-OCRv6 tiny](https://github.com/PaddlePaddle/PaddleOCR) by the PaddleOCR authors, in `app/assets/reader`, as [prepared for ONNX](https://github.com/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models) | Reads the words on your screen that no program tells him | Apache 2.0 |
| [Silero VAD](https://github.com/snakers4/silero-vad) | Notices when someone speaks | MIT |
| [Keyword spotter, zipformer 3.3M](https://github.com/k2-fsa/sherpa-onnx/releases/tag/kws-models) by k2-fsa | Notices his name | Apache 2.0 |
| [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), in `app/assets/brain` | The base of his own brain. We trained it further on simple requests, see `training`, so it is a changed version | Apache 2.0 |
| [MASSIVE](https://github.com/alexa/massive) by Amazon | Part of the sentences he was trained on. The data itself is not included, only numbers his network made from about 550 of the sentences (`basics.bin`) | CC BY 4.0 |
| [7-Zip](https://www.7-zip.org) (Windows only) | Unpacks downloads | LGPL 2.1 |
| [ical.js](https://github.com/kewisch/ical.js) | Reads your calendar for the morning talk | MPL 2.0 |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | Draws the code your phone scans | MIT |
| [ws](https://github.com/websockets/ws) | The line to televisions | MIT |
| The sign-in text for LG televisions (`app/hands/home-lg.json`) from [lgtv2](https://github.com/hobbyquaker/lgtv2) by Sebastian Raff | What the television needs to recognise a remote control | MIT |
| [Muse Code SDK](https://github.com/meta-models/muse-code-sdk) | Talks to Muse | MIT |
| [Mona Sans](https://github.com/github/mona-sans) | Font | SIL OFL 1.1 |
| Recorded lines in `app/ui/voices`, made with [Mike](https://huggingface.co/rhasspy/piper-voices), [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) and [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) | What he says during set up and when he wakes up | See the voices below |

Downloaded on first start, straight from the project that publishes them, and checked against a fixed fingerprint:

| Part | Licence |
| --- | --- |
| [Mike](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/mike/medium), a voice of the Piper project, the recommended one. It learned from [recordings that Nabu Casa collected for voice programs](https://github.com/OHF-Voice/voice-datasets), on the base of the voice [rdh](https://github.com/r-dh/dutch-vl-tts). TiJarvis adds a few steps in front of it on your computer, so that his speech engine can use it, see `app/voice/mike` and `studio/mike` | Both sets of recordings: CC0, public domain. The collection of voices: MIT |
| [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) voices by Supertone (Robert, James, Oliver, Sarah, Grace; the names are ours) | OpenRAIL-M, which has rules for use |
| [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voices, only if you choose one of them | Apache 2.0 |
| [MediaPipe models](https://ai.google.dev/edge/mediapipe/solutions/guide) by Google for faces, bodies, hands and objects, only for the abilities you activate | Apache 2.0 |
| [TitaNet small](https://catalog.ngc.nvidia.com/orgs/nvidia/teams/nemo/models/titanet_small) by NVIDIA, tells voices apart, only if you teach him your voice | Apache 2.0, the licence of the NeMo Toolkit |
| [Kokoro shqip](https://huggingface.co/llafazani/kokoro-shqip) by [Llafazani](https://llafazani.com), made from Kokoro by hexgrad: the Albanian voices Agon and Dardan, only if he speaks Albanian. Both are synthetic, not the voice of a real person. TiJarvis joins its two files into one on your computer; the frame for that, with these two voices and three of Kokoro's, is in `app/voice/sq-voice`. The rules that turn letters into sounds are ours, after theirs | Apache 2.0 |
| [Whisper small Albanian](https://huggingface.co/mandododo/whisper-small-albanian-futo) speech recognition by mandododo, made from Whisper by OpenAI, only if he speaks Albanian. TiJarvis changes the format on your computer; the empty frames for that are in `app/voice/sq` | MIT. Its author notes that two of the things it learned from state no licence |
| [Parakeet TDT 0.6b v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) speech recognition by NVIDIA | CC BY 4.0 |
| [Parakeet 110m](https://huggingface.co/nvidia/parakeet-tdt_ctc-110m) speech recognition by NVIDIA, English only, if you choose the light hearing or the computer has little memory | CC BY 4.0 |

Claude Code (Anthropic), Codex (OpenAI) and Muse Code (Meta) are not part of TiJarvis. They are downloaded unmodified from their makers only when you press Connect, and their own terms apply. Weather data comes from [Open-Meteo](https://open-meteo.com) (CC BY 4.0).

TiJarvis is an independent project. It is not made, endorsed or sponsored by Anthropic, OpenAI, Meta, NVIDIA, Marvel or Disney. All names belong to their owners.
