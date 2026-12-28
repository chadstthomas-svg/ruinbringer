# Developer duels

Append `?duel=harbinger&form=3&controller=human&clash=neutral&range=120&seed=19&xp=0` to the game URL. Choose **Single missions**, **Free Rampage**, then pick Kest and start. The example places final-form Kest opposite Ixion. For the other side of the matchup, choose Ixion and set `duel=kest`. Remove the query to return to ordinary Free Rampage.

Only a live Free Rampage round with a different, valid opponent activates the preset. It leaves campaign progression, high scores and saved loadouts alone. Both slots use the game's rival combat rules, identical starting XP, stock gear, no army, no destruction XP, no cheats and no Surge. Human controls still select the first slot's moves.

| Query field | Accepted values |
| --- | --- |
| `duel` | Gorrath `titan`, Vael `astral`, Ixion `harbinger`, `hrimnar`, `vespera`, `nhalos`, `orren`, `kest`, `lyra` |
| `form` | Hold `0`, `1`, `2` or `3` for 60 simulation seconds. Choose `grow` for up to 120 seconds from base through III, queuing the next change below 50%, 30% and 30% HP respectively. |
| `controller` | `human` against the standard rival, `rival` to watch two standard rivals, or `pressure` to have both pursue close combat, using real energy costs and cooldowns |
| `clash` | `neutral` ignores tap bonuses on both sides and dissipates a dead heat after nine seconds. `off` disables clashes in the preset. |
| `seed` | Unsigned integer for the map and independent controller streams. Display frame timing and scenery can still affect live results. |
| `range` | 35–420 m. The game looks for a clear spot at the requested distance and falls back to the map's rival spawn if necessary. Check `window.__game.duel.actualRange` in developer tools. |
| `xp` | 0–30,000 for both fighters |

## Verification

Run from a trusted checkout with Node 26 and `three@0.186.1` available. The browser check also uses `playwright-core`, Edge and `jolt-physics@1.0.0` or a `RUIN_JOLT_FILE` path pointing at its WASM-compatible build.

```sh
node tests/combat/melee-gate.mjs .
node tests/browser/duel.mjs .
node tests/combat/duel-gate.mjs . rival 0 1 quick 30
```

The melee test loads the actual baked meshes and measures animated wrist contact. The large batch runs use a flat street, production joint animation and bone emitters, an unrendered skeleton, and sound and graphics stubs. Each result includes starting distance, first attack command and frame, actual HP loss by source, control time, travel, form history, knockout or timeout. The scripted normal-difficulty comparison uses the usual rival health, power and form limits against an unupgraded pilot. An empty street offers no destruction XP. This comparison isolates combat rules and cannot predict campaign completion rates.

## Reproduce the paired review

Arguments after the checkout are controller, first seed, count, pair set, simulation Hz and an optional test variation. The full set covers all 36 matchups with both assignments. A separate cohort repeats the 18 small-versus-titan matchups. Within a pair each character carries its own decision stream across slot swaps. Each block of six seeds starts at 42, 155, 310, 85, 215 and 360 m. Redirect logs to a scratch folder outside the game repository.

```sh
node tests/combat/duel-gate.mjs . rival 0 6 all 30 > ../rival.jsonl
node tests/combat/duel-gate.mjs . pressure 0 6 all 30 > ../pressure.jsonl
node tests/combat/duel-gate.mjs . normal 0 6 all 30 > ../normal.jsonl
node tests/combat/duel-gate.mjs . rival 6 6 mixed 30 > ../holdout-rival.jsonl
node tests/combat/duel-gate.mjs . pressure 6 6 mixed 30 > ../holdout-pressure.jsonl
node tests/combat/duel-gate.mjs . rival 0 6 mixed 30 trial > ../trial-rival.jsonl
node tests/combat/duel-gate.mjs . pressure 0 6 mixed 30 trial > ../trial-pressure.jsonl
node tests/combat/duel-gate.mjs . rival 0 12 mixed 30 chain > ../chain-rival.jsonl
node tests/combat/duel-gate.mjs . pressure 0 12 mixed 30 chain > ../chain-pressure.jsonl
node tests/combat/duel-report.mjs ../rival.jsonl ../pressure.jsonl ../normal.jsonl ../holdout-rival.jsonl ../holdout-pressure.jsonl ../trial-rival.jsonl ../trial-pressure.jsonl ../chain-rival.jsonl ../chain-pressure.jsonl
```

The reporter checks side swaps, starting HP, distances, held forms and movement. It separates timeouts and double knockouts from decisive wins. See [the recorded results](duel-results.md).

The optional `trial` reruns the earlier handoff sensitivity test. Increasing the health or power of five titans brought the three small fighters close to 50% overall with the standard pilot, but it dropped Tier II Kest and Lyra close to 20% against close pressure. Those values stay confined to the test.

The `chain` stress test uses the same numbers at every tier. Direct skill damage is multiplied by 0.8 for Orren and 0.6 for Kest and Lyra. Lyra's melee multiplier drops by 10%. Orren keeps his opening hit, with a 0.56 multiplier on follow-up contacts during the existing combo window. These changes run only in the CLI fixture.

Across both six-seed cohorts in that test, Kest and Lyra each won 52–54% of decisive fixed-form rounds with either pilot. Orren still won 61.1% with the standard pilot and 56.4% under close pressure. The independent second cohort put Orren at 64.1% and 53.8% respectively. The standard pilot gave Tier II Orren 82.6%, while Kest won under 40% of progression knockouts with either pilot. The results support keeping the live stats unchanged pending human review.

Human review should alternate sides on the same map, seed and distance. Record missed hits and ceiling or wall interruptions, especially Vael's approach against the smaller trio, Vespera's last feather, and whether a defender can act between Orren's two smashes. Keep a timeout separate even when one fighter has more HP. Automated pilots alone cannot establish parity for human players.
