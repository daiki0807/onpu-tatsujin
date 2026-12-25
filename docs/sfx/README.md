# Instrument hits

Sound generated the isolated taiko, marimba and hand clap effects. The WAV files are trimmed, level-adjusted mono PCM at 24 kHz. The two claps are separate takes.

# Original finisher sounds

`dondon_finisher.wav` is a procedurally synthesized, non-musical firework sound made specifically for Dondon's finisher (approved version 2). It is mono 44.1 kHz, 16-bit PCM, 1.72 seconds; the report begins at 0.480 seconds to match the animation. Its peak is -7 dBFS. No external samples were used. The existing shared firework, boom, and instrument sounds are unchanged.

The remaining six finishers use original procedural effects in the same 44.1 kHz, mono, PCM16 format. They are played at their original speed from launch, with the main action at 0.480 seconds. Each dedicated WAV plays alone, without extra drums, chimes or hall reverb. The results screen keeps its visual timing and waits for the tail before sounding its fanfare. If a dedicated buffer is not available, the game plays its previous combination of effects.

| File | Finisher | Duration |
|---|---|---|
| `nobiru_finisher.wav` | ノビール「ひかり玉」 | 1.72 s |
| `tatamaru_finisher.wav` | タタ丸「つむじかぜ」 | 1.96 s |
| `takoking_finisher.wav` | タコキング「大波がえし」 | 2.42 s |
| `goro_finisher.wav` | ゴロウ「いなずま返し」(revised lightning, v2) | 3.38 s |
| `ryuga_finisher.wav` | リュウガ「でんせつの大合奏」 | 2.46 s |
| `tsukikage_finisher.wav` | ツキカゲ「満月の大花火」 | 2.44 s |
| `kaguraou_finisher.wav` | カグラオウ「天地鳴動」 (original procedural drum/ground rumble, -7 dBFS) | 3.10 s |

# CC0 Sound Effects

All `.mp3` files in this directory are derived from **CC0 1.0 Universal (Public Domain)** audio assets sourced from:
- https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds

Files were trimmed, normalized, converted to mono 44.1 kHz MP3 for broad browser compatibility (including iOS Safari and school Chromebooks), and kept under 140 KB total.

| File | Original CC0 Source |
|---|---|
| `sword_slash.mp3` | `80-CC0-RPG-SFX/blade_02.ogg` |
| `sword_slash_heavy.mp3` | `80-CC0-RPG-SFX/blade_03.ogg` |
| `sword_draw.mp3` | `Micro Pack - Kitchen Knives/Big Knife - Unsheath 1.wav` |
| `swish.mp3` | `Micro Pack - Organic Wooshes/Slash.wav` |
| `parry.mp3` | `80-CC0-RPG-SFX/metal_02.ogg` |
| `gong.mp3` | `100-CC0-SFX/gong_01.ogg` |
| `firework.mp3` | `25-CC0-bang-sfx/fw_02.ogg` |
| `boom.mp3` | `25-CC0-bang-sfx/cannon_01.ogg` |
| `thunder.mp3` | `100-cc0-sfx-2/sfx100v2_thunder_01.ogg` |
| `wave.mp3` | `40-cc0-water-splash-slime-sfx/splash_01.ogg` |
| `roar.mp3` | `80-CC0-RPG-SFX/creature_roar_02.ogg` |
| `spell.mp3` | `80-CC0-RPG-SFX/spell_01.ogg` |
