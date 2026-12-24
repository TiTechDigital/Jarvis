# The frames of his Albanian hearing

`app/voice/sq` holds two model files without any numbers in them. `make.js` fills them on the owner's computer from the file its author publishes (`parts.json`, `earsSq`). This is how the frames were made, only needed again for another model:

1. Python with torch, openai-whisper, onnx, onnxruntime and safetensors, and next to these scripts `export-onnx.py` from [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx/blob/master/scripts/whisper/export-onnx.py).
2. `python convert.py Albanian-244-v2.bin out small 224` turns the author's file into the files his hearing reads.
3. `python frame.py Albanian-244-v2.bin out frame` takes the numbers out and writes down where each belongs.
4. Copy `frame/*` to `app/voice/sq`, set the type of `decoder.token_embedding.weight` to 2 and add the fingerprints of the finished files as `whole` in `map.json`. `make.js` stops when what it builds differs by a single byte.
