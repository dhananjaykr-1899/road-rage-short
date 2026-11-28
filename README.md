# road-rage-short

Wordless animated road-incident Shorts (Allyollyo-style). Separate from youtube-short-funkyfist.

## Pipeline
1. script/      shots.json (from wordless-road-shorts-script skill)
2. assets/      style_sheet -> characters -> cars -> inserts -> road_plates (generated in Google Flow, one locked style) ; sfx ; voice (own "Whoa!" takes)
3. remotion/    three.js hazy 3D road + flat 2D layers, driven by shots.json
4. renders/     final mp4 (2K, 30fps)
5. qa/          flicker.py, analyze_pacing.py, contact sheets
6. packaging/   titles, hashtags, tags (vidIQ)
7. learning.md  what worked / rejected, per video

## Rules
- Look: flat outlined 2D faces/dash over smooth hazy bloomed 3D road. 16:9 window centered in 9:16, black bars.
- Avg shot 1.5-2.2s, ~1/3 inserts, no dialogue, reaction voice only on open-mouth faces.
- Do not reuse funkyfist skills/kits/learning.

## Status
- prototype_py/: cloud Python renderer (rejected on quality; kept as reference for shot timing/logic)
- Next: generate assets in Flow, then build remotion/ project.

## Per-video workflow (current)
Videos live in `D:\youtube_shorts\road-rage-video\<DDMMYYYY>_<script_name>\` (path set in `tools\config.json`).
1. Make the script with /wordless-road-shorts-script and save it as `<that folder>\script\shots.json` (optional: `script\meta.json` {title, caption}, `character.txt`).
2. `flow\start-chrome.bat` -> sign in once, open your Flow project (image mode, 16:9, 1 output). Leave it open.
3. `start-editor.bat` -> opens blank at http://localhost:5173; pick the video. The editor creates its folders and project.json on first open.
4. Right panel "Images (Google Flow)": **Generate missing references** makes 1 image per second into `<video>\references\` (first it makes `_character.png`: attach it in Flow as the character reference, click Continue). **Redo this shot's image** regenerates the selected shot.
5. Review/correct every frame (swap image, motion, shake, flash, SFX, voice, Ask Claude), then **Render MP4** -> `<video>\renders\`.
CLI equivalents: `init-video.bat <name>`, `flow\gen.bat --video <name> [5 6 | --shot 12 --note "..."]`.
Mapping: second k shows the shot active at k+0.5. Each shot's image = reference nearest its middle; all its references are in `refs` in project.json. Shots under 1 s get an extra `ref_shotNN`.
Render is 1080x1920 @30fps (canvas). Remotion/three.js stage: not built yet.

## Editor (browser, legacy single-project notes)
Double-click `start-editor.bat` (or `npm run editor`) -> http://localhost:5173
- Timeline: drag shot edges to resize, click to seek, Space = play/pause, arrows = frame step
- Per shot: swap image (upload/pick), motion, shake, flash, SFX (synth library + your uploads), your own voice (mic record)
- Ask Claude: send current frame + request. Queued in requests/ -> tell Claude in chat "process requests". Set ANTHROPIC_API_KEY before starting for live answers with "Apply patch".
- Render MP4 button: renders frame by frame from the same preview code, needs ffmpeg in PATH (winget install ffmpeg). Output: renders/
- Project state: project/project.json (autosaved)

## Flow image generation (flow/)
Same method as inkflow: your own signed-in Chrome + injected helper.
1. flow\start-chrome.bat -> sign in once, open your Flow project (image mode, 16:9, 1 output). (Same InkFlowChrome profile as inkflow, so you are probably already signed in.)
2. flow\gen.bat            -> makes all missing assets in flow\prompts.json into assets\images\ (23 assets). It pauses after char_calm: attach it in Flow as the character reference, press Enter.
3. flow\gen.bat char_angry road_*        -> redo specific assets (old one kept as name.v1.png)
4. flow\gen.bat --shot 12 --note "..."   -> new image for shot 12 from its flow_prompt, set as that shot's image (reload the editor)
If playwright-core is missing, run flow\install.bat (it falls back to inkflow's copy automatically).

## Kit-scene pipeline (current, 2026-11-22) - supersedes Flow images + editor/stage3d.js for new videos
Whole video is one deterministic three.js page built from the CC0 kits in `D:\youtube_shorts\_kits` (use the `kit-road-scene-builder` skill), then rendered frame by frame.
0. Camera analysis (always first): `py tools\ref_shots.py "D:\youtube_shorts\reference\<video>"` -> `<video>\camera_analysis\` (shots.json + contact sheets). Label every shot with the camera types in the kit-road-scene-builder skill ("Camera rules") and save `camera_map.md` there. Example: `reference\상향등...\camera_analysis\camera_map.md`.
1. Reference frames: `D:\youtube_shorts\reference\<video>\images\frame_X.XXs.jpg` (every 0.1 s). "Take N images one by one" = the FIRST N consecutive frames, one shot per image, in order (never spread N shots across the whole video). An "N-second video" = the reference's first N s at its own shot timing (camera_map.md). Match framing and car positions of each image.
2. Scene: `_kits\_scenes\highway_gleam.html` (`window.setTime(t)`, `window.__ready`, `?t=`, `?capture=1`). Vehicles only from `_kits\vehicles` (hero sports-car, tailgater muscle-car, suv, 1990s-off-roader, dump-truck), two lanes, bright night look, 2D overlays for dash/wheel/hands/faces/mirror.
3. Serve + preview: `cd D:\youtube_shorts\_kits; python -m http.server 8765` -> http://localhost:8765/_scenes/highway_gleam.html?t=5 (hard refresh, Ctrl+Shift+R).
Edit only the scene the user names (`highway_gleam.html`); do not create new variant files.
4. Review in the **Scene UI** (`start-scene-ui.bat` -> http://localhost:5173/scene.html): scene and reference side by side at every frame, frame stepping (arrows), timeline with one block per shot (drag the right edge to change length), frame strip of all frames ("Build frame strip", zoom in to see each), per-shot camera/length/reference range/camera tweak, face mood keys, light cues (hb/brake/hide), car tracks, and "Note for Claude" (frame image + text -> `requests\scene_NNN.*`; then click **Fix pending notes with Claude**: the server runs the Claude Code CLI headless (`claude -p`, cwd `D:\youtube_shorts`, Read/Edit/Write only, `CLAUDE_BIN` / `CLAUDE_FIX_MODEL` env overrides), streams its steps into the UI, and marks each note done; then "Reload scene". Telling Claude "process scene notes" in chat still works). Edits save to `scene\highway_gleam.json`; the scene loads it with `?data=`. **Sound**: the "Sound cues" table (t = where the hit lands, gain dB, dur for loops/synths, low-pass Hz, mute, ▶ listen) uses `assets\sfx` (names from `sfx_map.json`) + synths (stalk_click, grunt_hmm, engine_drone, hb_flash, wind_hiss). The scene mixes it offline (`__scene.mixAudio`); Play in the UI plays that exact mix in sync, and `render_gleam.mjs` muxes the same mix with two-pass loudnorm to -12 LUFS / TP -1 (`NO_AUDIO=1` = silent).
5. Render only when asked: `scene-render\render_gleam.bat` or the UI's Render button (reads `scene\highway_gleam.json`) (default `STRETCH=4` = 8 s for 20 images; test: `$env:SECS=2`). Output `renders\highway_gleam_<date>.mp4`, 1080x1920 @30, 16:9 window centred. Needs ffmpeg + Chrome.
