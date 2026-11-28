# Background music library (YouTube Audio Library, attribution not required)
Analysed 2026-11-22 (spectrograms in _analysis/). Reference music: one instrumental track, ~83 BPM, F major, low pad/bass far under the effects.

| File | BPM | Key | Loudness | Vocals? | Use |
|---|---|---|---|---|---|
| After Image - The Soundlings.mp3 | 76 | F major | -9.1 LUFS, LRA 4.3 | none seen | **DEFAULT** - same key as the reference, near its tempo; built-in stops for drop/hit |
| Syntax - Freedom Trail Studio.mp3 | ~81 (half of 161) | D minor | -8.8 LUFS, LRA 3.5 | none seen (lead synth/guitar line) | alternate, darker; no stops (fades out at 189 s) |
| Once Was - Kwon.mp3 | 123 | F major | -7.9 LUFS, LRA 10.9 | none seen | lofi/EDM; quiet 0-12 s, big drop at 60 s; only for a lighter video |
| Azrial - The Soundlings.mp3 | ~72 (half of 144) | C major | -7.7 LUFS, LRA 2.7 | lead-guitar bends ~64-74 s | flat, no dynamics; avoid for build/payoff |
| This Is The End - Mireheart.mp3 | 70 | C major | -8.7 LUFS, LRA 3.3 | **likely vocal or lead line 0:46-0:56 and repeats** | listen before use; excluded by default |

## After Image cue points (track time)
- 0.0-4.0 quiet intro, 4.0-25.5 full groove
- 25.5-26.5 hard stop (1 s silence)
- 82.75 / 84.05 / 85.3 stutter stops -> 85.5 full hit  <- use as the payoff `drop` + `hit`
- 163.3 end

Placement rule: track_offset = hit - (t_hit - t_in), where t_in = music `in` time and t_hit = payoff `hit` time in the video.
Example (in 9.5 s, hit 46.2 s): offset 48.8 s, fade in 1.5 s, stutter stops land at 43.9-46.0, hit at 46.2.
Mix: music 10-15 dB under the effects (the file is -9 LUFS; expect about -24 to -26 LUFS in the mix), fade out under the final hold.

## Pick the track from the script (one track per video)
The script chooses the track by story mood, then aligns the track's `hit` with the payoff cut.

| Story mood | Track | `hit` (track s) | `drop` before hit | Notes |
|---|---|---|---|---|
| Tense night karma / revenge (tailgater, high beams, brake-check) - DEFAULT | After Image | 85.5 | built in: stutter stops 82.75-85.3 | alt hit 26.5 after the 1 s hard stop at 25.5 |
| Dark, menacing villain (truck bully, aggressive chaser) | Syntax | 116.5 | cut music 1.5 s before the hit | D minor, steady; alt hit 62.0 |
| Light / comic / smug payoff (lane hog, slow cutter gets stuck) | Once Was | 62.0 | built in: quiet bar before the drop | quiet 0-12 s suits a calm cold open; lofi feel |
| Fast chase, short video (< 40 s), no build needed | Azrial | 29.25 | built in: gap before 29.25 | flat loudness; lead-guitar bends ~64-74 s |
| (excluded) | This Is The End | 72.0 | - | likely vocal/lead line at 0:46; only if the user clears it |

Rules:
- offset = hit - (t_hit - t_in). If offset < 0, start the music later (t_in = t_hit - hit) or use the alt hit.
- If the track has no built-in drop, mute the music for 1-2 s before t_hit (the `drop` cue).
- Fade in 1.5 s at t_in; fade out over the final hold; keep the music 10-15 dB under the effects.
- Never use the same track in two consecutive videos.

## Not downloaded yet: candidates to suggest (YouTube Audio Library, attribution not required)
Shortlisted from the library by genre/mood (not listened to; check for vocals before use). When a script's mood has no good track above, suggest 1-2 of these.

| Mood it suits | Track | Artist | Genre / Mood | Length |
|---|---|---|---|---|
| Dark chase, trailer-hybrid | Racecar | The Grey Room / Density & Time | Cinematic / Angry | 2:51 |
| Dark chase, trailer-hybrid | Radar | The Grey Room / Density & Time | Cinematic / Angry | 2:56 |
| Tense standoff, slow build | Standoff | Density & Time | Cinematic / Dramatic | 2:49 |
| Short, punchy chase (<40 s) | Shadow Chase | Jimena Contreras | Cinematic / Angry | 1:33 |
| Night stalker, menacing | Night Hunt | Jimena Contreras | Cinematic / Angry | 1:30 |
| Gritty rock revenge | Buckle Up | Jeremy Korpas | Rock / Angry | 2:12 |
| Gritty rock, pressure building | Pressure Cooker | Jeremy Korpas | Rock / Angry | 2:36 |
| Fast, cocky payoff | Overdrive Ride | Dan Lebowitz | Rock / Angry | 2:04 |
| Heavy, dark rock | Thunder | Telecasted | Rock / Dark | 2:37 |

Search recipe for anything else: YouTube Studio > Audio library > Music > License type: Attribution not required; Genre Cinematic / Dance & Electronic / Rock (never Pop, Hip Hop & Rap, R&B & Soul); Mood Dark / Dramatic / Angry (Calm for an outro); want ~75-95 BPM, >= 60 s, a stop or breakdown before a big section, no vocals. Save the MP3 into this folder and ask Claude to analyse it (BPM, key, hit point) and add it to the table above.
