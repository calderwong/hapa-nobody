# Hapa Nobody · Four connected changes

[Working branch](https://github.com/calderwong/hapa-nobody/tree/codex/identity-reference-studio) · [NOB-1](http://127.0.0.1:5188/#/review/work-without-a-board/NOB-1) · [Original playtest](http://127.0.0.1:5188/#/playtests/PT-101)

**Open the offline kit’s `studio.html`.** From the source checkout on macOS, with the locked tools already installed, the one-step preview is `npm run build && open dist/studio.html`. It uses the CPU. **Open simulation** loads the heavier WebGPU viewer separately. Keep the two HTML files together.

## Where to look

| Quest | Try this | Source |
| --- | --- | --- |
| [OW-Q615](http://127.0.0.1:5188/#/quests/OW-Q615) | **Watch four faces → Try a mix → A familiar voice**. Change the delay and strength of the smile, then try **Caught in rain**. | `src/motion/repertoire.ts`, `reactions.ts` and `src/studio/reaction-panel.ts` |
| [OW-Q616](http://127.0.0.1:5188/#/quests/OW-Q616) | **Edit → Look → Growth & cuts**. Try a clipper cut at week 0 and a side sweep at week 6. **Compare weeks** and undo. | `src/identity/growth.ts`, `src/studio/fibers.ts` and `src/kil/kil.wgsl` |
| [OW-Q617](http://127.0.0.1:5188/#/quests/OW-Q617) | **References → From Avatar Builder → Try sample cast**. Pick Mika, choose Front, Side and Detail, then **Start study → Place sample marks → Use measurements**. Select Side to fit depth. | `src/builder/` and `src/studio/measure.ts` |
| [OW-Q618](http://127.0.0.1:5188/#/quests/OW-Q618) | Run `node tools/builder.mjs --example --out ../sample-studies`. Open its `index.html`, then load `comparison-001.nobody.json` in Studio. | `tools/builder.mjs` and `tools/builder/` |

For Builder itself, choose its data folder in Studio. For multiple Avatars, use `node tools/builder.mjs --ids ID1,ID2 --out ../my-studies` with IDs from `--list`. Use `--input FILE` for linked Studio measurements and `--resume DIR` for an interrupted run. Choose a new output folder for changed inputs. Node 24.2+ and the installed Apple command line tools are required for the automatic batch. Studio works without them. The library stays read-only. Local exports contain identifiers, measurement data and small picture previews. Keep them outside Git.

## Measured on December 28, 2026

- Type checking, 61 tests, paired and standalone builds passed. The offline browser opened a batch fit, applied a reaction and compared four grooming dates. The picker was exercised at desktop and 390 px widths. A changed front image was refused.
- The 23 presets include 12 feelings, four responses and seven environmental cues. Two can overlap on the original controller. A detailed week-five wind and laugh clip decoded to 96 frames in four seconds at 24 fps. A take transfers timing separately from appearance.
- The real Builder **index only** yielded 107 Avatars, 6,567 asset entries and 2,893 local image candidates. The remaining 3,674 entries were unsupported or unassigned. Availability and likeness were tested on synthetic material only.
- The seven-card fixture produced three fits and four review cases covering a blank picture, a missing file, an empty card and a side-only view. An interrupted run kept its finished identity and rejected changed bytes. The three-person example reopened with all three records verified.

## Weakest point and recommendation

Keep the hand controls beside automatic fitting. Five front ratios and optional profile marks adjust one artist-fitted head. The three synthetic fits recovered different hair shades, but jaw shape, eyelids, lighting and hair coverage still differ. Jules hit the width and jaw limits with a 7.8% residual in pupil-spacing units. Ari and Mika each had less than 0.05% residual against the estimated ratios. Those values measure the solver's fit, not visual likeness. Color sampling is sensitive to illumination and headwear. Use `--geometry-only` or turn off **Use portrait colors**. Short styles share the original strand roots.

Review this branch as a unit. The original viewer remains at `index.html`. Closing Studio or opening that file directly leaves the original path available. No Avatar Builder or Embody source change, migration, new package or paid API is required.

## Original work

[Ediz Ege Mercan](https://github.com/EddizEge) directed [Nobody](https://github.com/EddizEge/nobody). [Meet him](https://lab.edizegemercan.com/play/nobody/) · [Watch the film](https://lab.edizegemercan.com/posts/nobody/#film) · [Read the article](https://lab.edizegemercan.com/posts/nobody/) · [Original credits](https://github.com/EddizEge/nobody#credits). The measured Gemini portraits and original fitting scripts were not included upstream. The [full credits](NOTICE.md) preserve the creator’s Claude Code attribution, Ekman and Friesen’s Facial Action Coding System and the cited research.
