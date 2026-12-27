# Muscle model

`muscles.glb` comes from https://github.com/kalibismail/hoik-muscle-model and is licensed CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).

It is adapted from Z-Anatomy (https://github.com/Z-Anatomy/Models-of-human-anatomy), which builds on BodyParts3D, © The Database Center for Life Science. See the source repository for the full credits and the list of changes its author made.

The dashboard mockup loads the model from `docs/design/model/muscles.glb.js`, a base64 copy that is not committed. Recreate it from `vstreak-mobile/` with:

    mkdir -p docs/design/model && { printf 'window.MUSCLES_GLB="'; base64 -w0 assets/models/muscles.glb; printf '";\n'; } > docs/design/model/muscles.glb.js
