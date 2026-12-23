#!/bin/bash
# Builds TiTech Man again: ./make.sh [pieces…]   Pieces: helmet torso hips thigh shin foot pad arm fore hand
# Needs Python 3.13 with "pip install bpy==5.3.1 scipy scikit-image shapely pillow" (bpy is Blender itself), node, and the
# font Gabarito in weight 600 (Google Fonts, OFL) for the name on the helmet: SUIT_FONT=/path/to/it.ttf
# A photo of him in Blender: python whole.py photo.png 1000 1250 36 ".45,.03,4.3,0,.955,0" "" dark
set -e; cd "$(dirname "$0")"; mkdir -p out; PY=${PY:-python3.13}; ALL="helmet torso hips thigh shin foot pad arm fore hand"
node figure.mjs; for group in "helmet" "torso hips arm" "thigh shin hand" "foot pad fore"; do (for m in $group; do [ -z "$1" ] || [[ " $* " == *" $m "* ]] || continue; OMP_NUM_THREADS=1 $PY bake.py $m; done) & done; wait
$PY pack.py ../../app/ui/suit-data.js $ALL
