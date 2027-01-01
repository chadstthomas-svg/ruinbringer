# Paired duel results

13392 fights in 6696 side-swapped pairs. A win rate uses only single knockouts. Each row with no winner stays in the timeout or double knockout count. Time limits are 60 simulation seconds for fixed forms and 120 for progression.

| Rules | Fights | Single KO | Double KO | Timeout | Slot A wins | First command wins | Mean duration (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rival AI | 3240 | 3053 | 1 | 186 | 52.0% | 58.6% | 35.6 |
| Close pressure | 3240 | 3234 | 3 | 3 | 50.3% | 53.6% | 20.4 |
| Normal difficulty | 432 | 431 | 0 | 1 | 0.0% | 49.8% | 44.2 |
| Rival AI with trial values | 1080 | 993 | 0 | 87 | 51.5% | 57.1% | 39.0 |
| Close pressure with trial values | 1080 | 1077 | 2 | 1 | 50.9% | 46.6% | 22.1 |
| Rival AI with chain test | 2160 | 1979 | 2 | 179 | 51.5% | 57.6% | 39.0 |
| Close pressure with chain test | 2160 | 2157 | 2 | 1 | 49.1% | 55.6% | 23.8 |

First-command rates omit simultaneous inputs. Both slots use the same combat rules in developer duels. Normal difficulty uses a scripted player without destruction XP and the normal rival modifiers on an empty street. Its slot A is always the player.

## Mixed-size matchups

The handoff proposes 45–55% across fixed forms and 40–60% per tier for each small fighter. Values outside these ranges need review. The trial and chain variants change only the test fixtures. See [duel methods](duels.md) for details.

| Controller | Fighter | Base | I | II | III | Fixed total | Progression |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rival AI | Orren | 49.3% | 60.1% | 83.9% | 75.8% | 66.7% | 64.8% |
| Rival AI | Kest | 73.4% | 57.4% | 51.8% | 65.0% | 61.9% | 50.4% |
| Rival AI | Lyra | 73.0% | 55.7% | 51.8% | 59.1% | 59.9% | 52.3% |
| Close pressure | Orren | 74.3% | 77.1% | 84.0% | 79.9% | 78.8% | 68.8% |
| Close pressure | Kest | 68.8% | 61.8% | 50.0% | 51.7% | 58.1% | 46.5% |
| Close pressure | Lyra | 75.0% | 70.8% | 54.9% | 51.4% | 63.0% | 49.3% |
| Rival AI with trial values | Orren | 47.1% | 36.4% | 68.4% | 48.4% | 49.4% | 57.4% |
| Rival AI with trial values | Kest | 69.6% | 47.9% | 28.6% | 52.1% | 49.5% | 43.8% |
| Rival AI with trial values | Lyra | 69.6% | 43.7% | 32.8% | 46.4% | 48.2% | 42.9% |
| Close pressure with trial values | Orren | 66.7% | 73.6% | 77.8% | 76.4% | 73.6% | 68.1% |
| Close pressure with trial values | Kest | 59.7% | 48.6% | 21.1% | 43.7% | 43.4% | 29.2% |
| Close pressure with trial values | Lyra | 75.0% | 68.1% | 22.2% | 40.3% | 51.4% | 38.0% |
| Rival AI with chain test | Orren | 45.2% | 44.8% | 82.6% | 74.8% | 61.1% | 75.5% |
| Rival AI with chain test | Kest | 66.2% | 48.9% | 45.6% | 54.6% | 53.9% | 39.4% |
| Rival AI with chain test | Lyra | 64.7% | 42.8% | 53.6% | 53.3% | 53.6% | 49.2% |
| Close pressure with chain test | Orren | 40.6% | 54.2% | 70.8% | 60.1% | 56.4% | 66.0% |
| Close pressure with chain test | Kest | 63.9% | 54.9% | 47.2% | 45.8% | 53.0% | 39.6% |
| Close pressure with chain test | Lyra | 62.5% | 61.8% | 45.1% | 41.7% | 52.8% | 46.2% |

### Fixed forms by opponent

| Controller | Fighter | Gorrath | Vael | Ixion | Hrimnar | Vespera | Nhalos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rival AI | Orren | 68.7% | 76.8% | 65.6% | 44.0% | 79.1% | 61.5% |
| Rival AI | Kest | 65.2% | 66.3% | 68.8% | 38.5% | 72.0% | 60.0% |
| Rival AI | Lyra | 47.8% | 76.6% | 71.7% | 33.0% | 77.7% | 50.5% |
| Close pressure | Orren | 61.5% | 95.8% | 90.6% | 32.3% | 99.0% | 93.8% |
| Close pressure | Kest | 18.8% | 86.5% | 74.0% | 8.3% | 88.4% | 72.9% |
| Close pressure | Lyra | 27.1% | 91.7% | 75.0% | 19.8% | 91.7% | 72.9% |

### Independent seed check

| Controller | Seeds | Fighter | Fights | Wins | Timeouts | Double KO | Decisive win rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rival AI | 0–5 | Orren | 288 | 166 | 29 | 0 | 64.1% |
| Rival AI | 0–5 | Kest | 288 | 177 | 8 | 1 | 63.4% |
| Rival AI | 0–5 | Lyra | 288 | 178 | 11 | 0 | 64.3% |
| Rival AI | 6–11 | Orren | 288 | 186 | 19 | 0 | 69.1% |
| Rival AI | 6–11 | Kest | 288 | 169 | 8 | 0 | 60.4% |
| Rival AI | 6–11 | Lyra | 288 | 153 | 12 | 0 | 55.4% |
| Close pressure | 0–5 | Orren | 288 | 227 | 0 | 0 | 78.8% |
| Close pressure | 0–5 | Kest | 288 | 156 | 0 | 1 | 54.4% |
| Close pressure | 0–5 | Lyra | 288 | 183 | 0 | 0 | 63.5% |
| Close pressure | 6–11 | Orren | 288 | 227 | 0 | 0 | 78.8% |
| Close pressure | 6–11 | Kest | 288 | 178 | 0 | 0 | 61.8% |
| Close pressure | 6–11 | Lyra | 288 | 180 | 0 | 0 | 62.5% |
| Rival AI with chain test | 0–5 | Orren | 288 | 152 | 27 | 0 | 58.2% |
| Rival AI with chain test | 0–5 | Kest | 288 | 154 | 11 | 0 | 55.6% |
| Rival AI with chain test | 0–5 | Lyra | 288 | 157 | 11 | 0 | 56.7% |
| Rival AI with chain test | 6–11 | Orren | 288 | 164 | 32 | 0 | 64.1% |
| Rival AI with chain test | 6–11 | Kest | 288 | 146 | 8 | 0 | 52.1% |
| Rival AI with chain test | 6–11 | Lyra | 288 | 136 | 18 | 0 | 50.4% |
| Close pressure with chain test | 0–5 | Orren | 288 | 169 | 0 | 2 | 59.1% |
| Close pressure with chain test | 0–5 | Kest | 288 | 145 | 0 | 0 | 50.3% |
| Close pressure with chain test | 0–5 | Lyra | 288 | 146 | 0 | 0 | 50.7% |
| Close pressure with chain test | 6–11 | Orren | 288 | 155 | 0 | 0 | 53.8% |
| Close pressure with chain test | 6–11 | Kest | 288 | 160 | 0 | 0 | 55.6% |
| Close pressure with chain test | 6–11 | Lyra | 288 | 158 | 0 | 0 | 54.9% |

## Movement and damage

Mixed-size fixed rounds only. Means per fighter per round include both slot assignments. Travel includes knockback, dashes and vanishes. Damage columns show HP actually lost by the opponent. Skill includes direct techniques and counters. Shots and waves include Nova, delayed blasts and projectile effects. Falls include launches ending on the ground. Locked counts flings, grabs and heavy stagger.

| Controller | Fighter | Travel (m) | Locked (s) | Melee | Skill | Beam | Shots and waves | Falls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rival AI | Gorrath | 739.0 | 4.4 | 517.7 | 242.3 | 270.9 | 485.4 | 36.2 |
| Rival AI | Vael | 711.0 | 3.1 | 509.8 | 420.0 | 137.2 | 198.2 | 45.4 |
| Rival AI | Ixion | 748.2 | 3.7 | 473.0 | 307.0 | 155.0 | 322.1 | 104.2 |
| Rival AI | Hrimnar | 823.2 | 4.7 | 688.4 | 128.5 | 278.8 | 599.0 | 36.9 |
| Rival AI | Vespera | 862.4 | 3.9 | 632.4 | 50.1 | 195.9 | 388.7 | 54.2 |
| Rival AI | Nhalos | 904.8 | 4.5 | 597.1 | 254.7 | 166.9 | 337.9 | 111.9 |
| Rival AI | Orren | 737.7 | 3.8 | 555.2 | 424.4 | 370.7 | 503.2 | 23.8 |
| Rival AI | Kest | 890.5 | 3.1 | 612.3 | 618.1 | 231.9 | 265.5 | 77.1 |
| Rival AI | Lyra | 875.8 | 3.7 | 594.4 | 462.2 | 284.0 | 344.7 | 77.8 |
| Close pressure | Gorrath | 922.8 | 6.4 | 1370.6 | 87.0 | 0.0 | 37.4 | 105.5 |
| Close pressure | Vael | 779.4 | 5.1 | 746.9 | 188.8 | 0.0 | 56.6 | 23.5 |
| Close pressure | Ixion | 885.9 | 5.7 | 963.0 | 158.4 | 0.0 | 62.2 | 26.5 |
| Close pressure | Hrimnar | 980.3 | 5.9 | 1569.6 | 30.0 | 0.0 | 35.0 | 95.7 |
| Close pressure | Vespera | 893.0 | 5.5 | 804.4 | 52.4 | 0.0 | 120.8 | 18.3 |
| Close pressure | Nhalos | 1070.9 | 7.0 | 1034.9 | 138.8 | 0.0 | 77.8 | 28.0 |
| Close pressure | Orren | 873.1 | 4.9 | 1511.8 | 138.4 | 0.0 | 54.0 | 91.0 |
| Close pressure | Kest | 901.3 | 3.2 | 1076.1 | 431.3 | 0.0 | 64.1 | 21.5 |
| Close pressure | Lyra | 1043.6 | 3.7 | 1220.7 | 316.0 | 0.0 | 60.3 | 44.6 |

## Progression

Each fighter is counted once at the highest tier reached. Both duel pilots can cross at 50%, 30% and 30% remaining HP in successive forms when combat control returns. Normal difficulty caps the rival at II. The scripted player never earns XP on this test street.

| Rules | Fighters | Base | I | II | III |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rival AI | 1296 | 11 | 142 | 268 | 875 |
| Close pressure | 1296 | 33 | 213 | 242 | 808 |
| Normal difficulty | 864 | 484 | 380 | 0 | 0 |
| Rival AI with trial values | 432 | 1 | 37 | 97 | 297 |
| Close pressure with trial values | 432 | 11 | 57 | 86 | 278 |
| Rival AI with chain test | 864 | 1 | 98 | 199 | 566 |
| Close pressure with chain test | 864 | 19 | 129 | 133 | 583 |

## Evened small fighters, 31 December 2026

`EVEN` in `js/melee.js` scales what Orren, Kest and Lyra deal to a giant, form by form. Share of decisive rounds won against the six giants, `mixed` set at 30 Hz. Before: seeds 0-1 and 6-7. After: seeds 12-17, which were not used to choose the numbers.

| Pilot | Fighter | Base | I | II | III | Growing |
|---|---|---|---|---|---|---|
| Rival AI, before | Orren | 59% | 60% | 85% | 81% | 63% |
| Rival AI, after | Orren | 64% | 55% | 65% | 62% | 47% |
| Rival AI, before | Kest | 74% | 66% | 58% | 70% | 54% |
| Rival AI, after | Kest | 64% | 64% | 46% | 58% | 57% |
| Rival AI, before | Lyra | 72% | 50% | 48% | 56% | 46% |
| Rival AI, after | Lyra | 64% | 55% | 54% | 61% | 60% |
| Close pressure, before | Orren | 69% | 79% | 85% | 77% | 75% |
| Close pressure, after | Orren | 67% | 67% | 68% | 72% | 58% |
| Close pressure, before | Kest | 67% | 54% | 48% | 38% | 46% |
| Close pressure, after | Kest | 64% | 68% | 53% | 51% | 47% |
| Close pressure, before | Lyra | 69% | 73% | 65% | 54% | 47% |
| Close pressure, after | Lyra | 77% | 67% | 58% | 56% | 49% |

The small fighters still win somewhat more than half under close pressure. Scripted pilots cannot establish parity for people, so the remaining gap waits for human play.
