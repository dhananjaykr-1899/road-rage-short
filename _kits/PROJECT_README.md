# Kits (CC0 3D model packs)

Layout: `public/kits/<kit>/<pack>/...glb|gltf` (e.g. `public/kits/kaykit/furniture-bits/`, `public/kits/kenney/graveyard-kit/`).
The existing `public/bridge/kenney/` (168 models) stays where it is; the catalog reads it too.

Download (all CC0) and unzip only the glTF/GLB folder of each pack:
- KayKit: https://kaylousberg.itch.io (City Builder Bits, Furniture Bits, Restaurant Bits, Halloween Bits)
- Kenney: https://kenney.nl/assets/<pack> (furniture-kit, nature-kit, graveyard-kit, pirate-kit, food-kit, castle-kit, city-kit-commercial, city-kit-roads, car-kit, city-kit-suburban, building-kit, retro-urban-kit). From each zip copy only `Models/GLB format/` into `public/kits/kenney/<pack>/`.
- Already installed: Kenney Fantasy Town Kit (walls, roofs, fountain, stalls, watermill) in `public/bridge/kenney/`.
- Quaternius: https://quaternius.com (150 LowPoly Nature, LowPoly Buildings, Medieval Village)
- Installed: Quaternius Ultimate Nature Pack (OBJ converted to GLB with obj2gltf) in `public/kits/quaternius/ultimate-nature-pack/`; Stylized Nature MegaKit (glTF + textures) in `public/kits/stylized/nature-megakit/`. Source FBX/OBJ/Blend archived in `kits_archive/`.

Remotion copies all of `public/` into every bundle, so keep only packs you use here (archive the rest outside the project).
Pack tags live in `kit_tags.json`. After adding a pack:
    python scripts/kits/catalog.py && python scripts/kits/thumbs.py && python scripts/kits/sheets.py
Load in world code with `staticFile("kits/<kit>/<pack>/<file>.glb")`.
