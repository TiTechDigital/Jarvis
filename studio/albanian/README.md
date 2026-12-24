# The frames of his Albanian hearing and voice

`app/voice/sq` holds two model files without any numbers in them. `make.js` fills them on the owner's computer from the file its author publishes (`parts.json`, `earsSq`). This is how the frames were made, only needed again for another model:

1. Python with torch, openai-whisper, onnx, onnxruntime and safetensors, and next to these scripts `export-onnx.py` from [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx/blob/master/scripts/whisper/export-onnx.py).
2. `python convert.py Albanian-244-v2.bin out small 224` turns the author's file into the files his hearing reads.
3. `python frame.py Albanian-244-v2.bin out frame` takes the numbers out and writes down where each belongs.
4. Copy `frame/*` to `app/voice/sq`, set the type of `decoder.token_embedding.weight` to 2 and add the fingerprints of the finished files as `whole` in `map.json`. `make.js` stops when what it builds differs by a single byte.

The voice works the same way (`app/voice/sq-voice`, `parts.json`, `voiceSq`). Its author publishes it in two files, `llafazani_text.onnx` and `llafazani_decoder.onnx`:

1. `python voice.py pieces joined voices.bin` joins the two into one model that his speech engine reads, together with the voices: Agon, Dardan, and from Kokoro's `voices.bin` Michael, Emma and Sara. Every sentence is read after a short word that is never heard, so that he starts without hesitating.
2. `python voiceframe.py pieces joined app/voice/sq-voice` takes the numbers out. Copy the `whole` of `map.json` to `sha256` in `parts.json`.
