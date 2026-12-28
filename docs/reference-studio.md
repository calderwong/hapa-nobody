# Reference Studio

Use **studio.html** to find a face quickly, match a few proportions, then draw the same person across different shots. Save **one recipe per identity**. Save **one setup per job** to reuse the same camera and light on someone else. When skin, eyes and individual hairs matter, send the chosen face to **index.html** once and capture several views there.

Based on [Nobody](https://github.com/EddizEge/nobody) by [Ediz Ege Mercan](https://github.com/EddizEge).
[Meet him](https://lab.edizegemercan.com/play/nobody/) · [Watch the film](https://lab.edizegemercan.com/posts/nobody/#film) · [Article](https://lab.edizegemercan.com/posts/nobody/) · [Full research and code credits](../NOTICE.md#credits).
The original measurements came from Gemini portraits. Mercan credits Claude Opus 5.6 in Claude Code with the original code and measurement scripts.

Both pages work offline after the build. There is no generation service, account, model download or API key.

## Try a performance

Press **Watch four faces**. At age 38, the original, Ari, Mika and Jules run the same 12-second idle. Watch the slight changes of gaze, blink timing and breath. In the first menu switch to **Laugh & brow raise · 4 s**. Drag the timeline to compare the blink around frame 22 and the open mouth around frame 37. **Save take** keeps the movement. **Save lineup** keeps the four editable recipes with their independent idle settings. Switch to **Individual performances** to see them. **Edit** opens one face in Studio.

These examples are generated from ordinary settings. You can apply the two example takes to any other cast in **Side by side**. For a direct comparison link, open `studio.html#study`. The optional `npm run build:standalone` builds `dist/standalone/studio.html` for a one-file host. It opens on the same four faces with individual performances running. The separate WebGPU launcher is omitted.

## First run

With Node 24.2 or later and the lockfile in this checkout, run

```sh
npm ci
npm run build
```

Open `dist/studio.html` in a modern browser. Keep `dist/index.html` in the same folder for detailed captures. If you only need Studio, `npm run build:studio` builds just that page. In development use `npm run dev` and visit [the editor](http://127.0.0.1:5510/studio.html). The site root opens the heavier original experience.

1. Start with Rowan, Vale or Sen. Pick **Original** for the unmodified proportions. **Duplicate** gives your copy its own ID. Rename it.
2. Drag the head to rotate it. **Shape** adjusts proportions. **Look** controls appearance, camera and light. Click any numeric value to type it. Double-click a slider to reset it.
3. Try **Sheet → Orthographic sculpture**, then **View sheet**. Try **Studio lighting** to keep the pose and move the key light. Select a thumbnail to inspect its settings.
4. **Save recipe** writes a small JSON file. Keep this file for future changes. **Export → Reference pack** adds each shot as a PNG, a captioned or uncaptioned sheet, a reusable setup and a manifest.
5. **Open recipe** brings the face back. Undo and redo keep up to 60 changes in the current session. Closing the page clears unsaved edits. A comparison with Original only changes the preview.

## Generate a cast

**Generate a cast** puts the current face first and makes three more. Try **Next cast** or type a cast seed. **Spread** changes how far the features move away from the starting face. Uncheck **Complexion & eyes**, **Grooming** or **Idle styles** to keep that category. With independent idles enabled, the generated faces enter the performance at staggered times. Choose **Same performance** to compare proportions without differences in acting.

The same source recipe, cast seed, spread and switches reproduce the same choices. Each new cast gets distinct record IDs. The faces keep your camera, age and references. At full influence the generator retains the original trims on measured proportions. Additional sculpting can still affect the landmarks. Check **Current error** when a close fit matters. Fine details such as pores can vary even at zero spread.

Choose **Edit** below any face to work on that person. **Save lineup** keeps the editable cast and its original idle settings, even while previewing a shared take. Save it before leaving the comparison. Reopen the lineup with **Open recipe → See in motion**, or save a neutral comparison with **Still sheet**.

## Make a face from references

To practice with no outside files, choose **Add reference → Try a sample → Place sample marks → Use measurements**. Try the profile option too. These samples are projections from the model and have known landmarks. A real photograph will be less cooperative.

Use a relaxed, closed-mouth front view and a true side view of the same person. Keep the camera level and avoid wide-angle closeups. Use evenly lit images you have permission to use. Each PNG, JPEG or WebP may be up to 8 MiB and 16 megapixels, with a 16,384 px edge limit. Studio works on a canvas up to 1,280 px on its long side.

| View | Mark in order | What it guides |
| --- | --- | --- |
| Front | Both pupil centers, cheek edges, jaw corners, outer nostril wings, closed mouth corners, then the bottom of the chin | Face, jaw, nose and mouth widths, plus chin length |
| Profile, either direction | Nose root, front of upper lip, nose tip, front of chin, crown of skull | Nose and chin projection, plus upper head height |

Left and right refer to the image on your screen. Drag a mark to correct it. **Age in image** belongs to the source. The **Age** slider controls the output. Add up to four views and reduce **Weight** on a less reliable one. Zero weight removes its effect. Relative weights matter when multiple views constrain the same features.

**Use fitted proportions** sets influence to 100% and clears trims on measured features. Check the front and both profiles. If a feature hits a limit, check your placement and perspective first. Reduce **Reference influence** for a looser interpretation. Cheek fullness and brow ridge are artistic controls. Eye spacing remains tied to the original eye attachments.

**Current error** is the weighted RMS discrepancy of the chosen ratios after seed and trim changes. Front distances are measured in units of pupil spacing. Profiles use nose-root to upper-lip distance. A value of 2% means about 0.02 of those baselines. It cannot tell you how much a portrait resembles someone.

## Choose an Avatar in Builder

1. In **References → From Avatar Builder**, drop the Builder data folder, or use **Choose data folder** in desktop Chrome. It contains `avatar-store.json` and the `media` directory. Selecting the Builder root also works. The picker reads the index once per connection. It opens pictures for the current page and the selected study. No server, write access or media scan is needed. **Try sample cast** uses the Studio mesh to create three example Avatars locally.
2. Search by name or ID. Open a card to see all its candidate pictures. Pick **Front**, optionally **Side** and **Detail**, then **Start study**. Choose your own upright neutral front and true profile. The labels only suggest a viewing order. The app does not decide who is in a picture.
3. Mark points, set the age in the picture and choose **Use measurements**. With the sample cast, **Place sample marks** projects the actual mesh anchors. Select the **Side** thumbnail to fit its five points. A check mark indicates that a view has measurements. Selecting that picture again lets you measure it again with the same measurement ID and weight. The detail thumbnail enlarges a visual reference. **Use portrait colors** samples the unmarked front for initial face and hair colors. It starts off when remeasuring a fit. Use **Look** to correct for lighting and hair.
4. **Save recipe** stores the chosen Avatar's name, its ID, picture IDs, roles, SHA-256 fingerprints, any measured ratios and your settings. No paths or images are stored. **Open recipe** can replay the fit without the originals. Choose **Reconnect pictures** with the same folder to check the source files. Missing or changed pictures are flagged. **Update study** with a different selection removes the old picture's fit. A new Avatar starts a new identity with the current camera, age, motion and sheet. Use Undo for the previous study.
5. **Builder sources** shows the original IDs and digests. **Disconnect** releases the folder and pinned previews. **Unlink IDs** keeps the measurements, digests and name. Treat all such recipes, lineups and their exports as sensitive. A detailed simulation link carries the resolved controls alone.

Only the v1 Builder store and directly linked PNG, JPEG and WebP files under `/media/` are read. The store limit is 768 MiB, with up to 5,000 Avatars, 150,000 asset entries, 12,000 pictures per card and 16 million retained picture metadata characters. The picker shows eight items at a time and reports unsupported records separately. A candidate can still be missing, too large or unreadable on disk. Reconnect to refresh the index after making changes in Builder.

## Run a Builder batch

Run these in the repository with Node 24.2+ on macOS. Fitting uses the installed Apple command line tools, ImageIO and Vision. It needs no service, additional package, image upload or Builder changes. To try the entire process on three generated front portraits without touching Builder, run the first command. The second command checks that same run again.

```sh
node tools/builder.mjs --example --out ../sample-studies
node tools/builder.mjs --example --resume ../sample-studies
```

Open `index.html` in the result folder. To animate the fits, use **Open recipe** in Studio with `study-001.nobody.json` or `comparison-001.nobody.json`. Each comparison has two to five people. Example pictures are rendered in memory. Their source IDs refer to the synthetic run alone. Use `--example` to regenerate them. **Reconnect pictures** is for saved Builder sources.

For a real local study, use only images you have permission to use. The default data directory is `~/Desktop/hapa-avatar-builder/data`. Use `--data DIR` for another Builder root or data folder and repeat it on resume. Use a fresh folder under an existing parent outside both checkouts.

```sh
npm run builder -- --list
npm run builder -- --ids ID1,ID2 --age 38 --attempts 3 --out ../my-studies
npm run builder -- --resume ../my-studies
npm run builder -- --input ../my-studies/comparison-001.nobody.json --out ../checked-studies
npm run builder -- --all --check
```

- **Choose the scope.** `--list` displays names and IDs locally. Replace ID1 and ID2 with actual IDs or repeat `--id` for IDs containing commas. `--all` selects every valid Avatar ID. Use `--check` in place of `--out DIR` to count the planned selection without reading image bytes. The command refuses more than 128 subjects instead of truncating. The report includes invalid IDs, unselected Avatars, missing IDs, unsupported assets and every attempted candidate.
- **Prefer a hand fit.** `--input` accepts a Studio recipe or lineup with Builder links. The batch verifies all linked bytes. It preserves saved proportions, corrections, hair, camera, motion, weights and record IDs. A linked front without marks gets an automatic fit. A linked profile needs manual measurements to affect depth. A detail is a visual guide. A missing or changed pin calls for review. The batch never silently substitutes another front for a pinned one.
- **Automatic fitting.** The default age is 38. Set `--age` from 8 to 90 for new fits. The batch tries up to three pictures per person, adjustable with `--attempts 1` through `6`. It prefers motion source and front portrait labels. A usable front needs one sufficiently large, upright face. The detector estimates cheek, jaw, nose and lip widths and chin height in pupil-spacing units. The small corrections for contour placement in `tools/builder/front.mjs` were calibrated on synthetic renders. Use `--raw` to omit them. New studies also sample forehead, cheek and crown patches for initial pigment, flush and a hair palette. These estimates are sensitive to lighting, makeup, cropping and headwear. Use `--geometry-only` to leave colors unchanged. With `--input` the saved appearance always wins. No age, identity or hairstyle is inferred. The solver can hit shape limits. Check the output against the actual reference. A small ratio error can still mean a poor likeness.
- **Recovery.** The command reads one candidate at a time. It compiles one temporary helper per run and bounds each observation to 20 seconds. If interrupted, use `--resume`. It checks selected metadata, the source fingerprints for finished fits and saved output bytes, then continues pending records. It will refuse conflicting output. Reviewed failures are retained. Use a fresh directory to retry with new pictures or settings. `report.json` contains status and provenance, `run.json` the fixed selection and IDs. A run with review cases still produces a sheet.
- **Storage.** Each directory has a 72 MiB file budget, including receipts, previews, report and lineups. There is no database or full-size copy. The output contains a small source thumbnail per unique selected front digest, plus the generated face at 200 × 250. Keep these local. Each generated recipe can feed the normal `npm run references` command with a saved take or reaction.

## Grow, trim and restyle hair

Open **Look → Growth & cuts**. Pick Scalp, Beard, Brows or Lashes and choose a style. Try a Clipper cut at week 0, move to week 6 and choose Side sweep. Scrub back to week 5. **Play 12 weeks** shows the whole timeline once. It stops if you leave the tab, hide the page or begin another edit. **Compare weeks** puts up to four dates side by side with the same identity, motion and camera. A cut near the middle selects the week before and after it. You can also choose specific dates from the command line.

- Each style is one undo step. Change chips under the dials jump to the relevant area and week. **Remove change** removes just that area's changes at that date. **Clear timeline** keeps the base trim.
- **Cut length** is relative to the original age-specific fiber length. **Growth rate** controls new length. Set it to zero to hold a length. Color, density and weather edits do not reset growth. The timeline accepts 12 changes, each combining all edits to one area in one week.
- A positive hairline or edge trim thins along the existing boundary. Negative values fill the edge within the original roots. **Gray** adds to aging. **Wetness** darkens and flattens. **Crosswind** bends the tips along the head's left–right axis. The wind and rain performances also affect strands briefly.
- Growth is an art control. The preview and detailed solver have different strand counts and lighting. Both limit the lengths of scalp, beard, brow and lash fibers to 36, 18, 10 and 9 mm respectively. A shave may leave follicle shading in the original materials. The rig supports short cuts. It has no shoulder-length hair simulation.
- A saved recipe stores the full schedule in `groom.care`. A simulation starts at the selected week. Change the timeline in Studio and reopen the simulation for a different week. An ordinary take carries the performance alone.

```sh
npm run references -- --preset Vale --weeks 0,5,6,12 \
  --cut 0:scalp:length=8 --cut 6:scalp:style=side,length=164,wet=18 \
  --cut 0:beard:length=0,rate=74 --out exports/growth
```

Use `--week 5` to select a single week or `--weeks 0,5,6,12` to compare two to five. Use the same flags with a saved recipe or with `--reaction`. A change takes the form `WEEK:ZONE:SETTINGS`. Use `scalp`, `beard`, `brows` or `lashes`. Available settings are `length`, `rate`, `line`, `density`, `gray`, `wet`, `wind` and `style`. Use `natural` for all areas. Scalp also accepts `fade`, `side`, `part`, `brush` and `fringe`. Beard also accepts `goatee`, `moustache` and `jaw`.

## Motion and replay

Open **Motion** and let the portrait sit for half a minute. The idle engine schedules glances, blinks, changes of posture and small facial actions on its own. Click **Smile**, **Brow**, **Laugh** or a gesture from the menu to interrupt it. The expression relaxes back into the idle sequence. A remembered smile has a lead-in. Click **Touch face** and pull a cheek to see local movement and a reaction. Switch Touch face off to orbit again.

**Pause** holds the current expression while you change the camera. Space does the same when the portrait has focus. **Neutral** shows the unanimated surface used by the shot strip, regular still exports and OBJ. **Frame PNG** saves the live pose at the sheet width. The viewer stops advancing behind a dialog or hidden tab. Reduced-motion users start on Neutral and can press Play.

**Side by side** compares the original with the current face. Choose **Original + studio faces** for a cast, or add up to three saved recipes. Same performance shares the lead actor, age and camera. Individual performances use each recipe’s own settings. **Load take** plays a saved performance on everyone. In a basic synchronized comparison **Save lineup** stores the shared age and fixed motion seed. Generated casts and imported lineups keep their original settings.

### Directing a face

Style is a starting point. Each dial is a percentage relative to the original behavior at the selected age. The age model is applied first. A 100% setting leaves that channel unchanged.

| Control | What changes |
| --- | --- |
| Idle frequency | Spacing of spontaneous gestures. Actions take their original time to play. |
| Expression | Intensity of expressive muscle commands and reactions. |
| Head movement | Slow posture shifts and the movement accompanying gestures. |
| Blink rate | Spacing of spontaneous blinks. Reflexes and the greeting have their own timing. |
| Breathing rate | Lengths of inhalation, exhalation and rest. |
| Eye contact | How long attention holds and how often the eyes drift away. |
| Warmth | Resting cheeks, brow and mouth corners, and tendency to smile. |

**Save recipe** stores these settings. By default each identity gets its own behavior stream. Uncheck **Use the identity seed** to choose a motion seed without changing appearance. Select **New** beside the motion seed for a fresh sequence. To repeat an idle exactly, turn **Follow pointer** off, click **Replay**, then leave the face untouched. A recipe starts a performance from the beginning. It does not store the elapsed time or input history.

**Idle start** runs the actor for 0–20 seconds before the first frame. At zero the original greeting plays. Try 6 seconds to open on an idle. This offset belongs to the saved motion settings. It does not move the take’s cue times.

### Reusing a take

1. Open **Record a take**. Choose 4, 8 or 12 seconds. Leave both cues on Natural idle for an uninterrupted performance. Otherwise choose actions at the two labeled times. Play or scrub the preview.
2. **Save take** writes a small file with just the age, seven dials, resolved motion seed, duration, optional reactions and cues. Select another face, then choose **Load take** inside this dialog or open the file with **Open recipe**. The new subject retains its appearance, camera and lighting. **Use current dials** returns to that subject’s initial take.
3. **Export clip** renders at 24 fps on a fixed clock. WebM uses VP8 at 512 × 640 when the browser provides a compatible encoder. Animated PNG is a lossless 320 × 400 option. Both are silent. The encoded data has a 64 MiB ceiling. A shorter take uses less memory. Cancel or close to stop.

For higher detail, open the simulation, then its **Motion** panel. Direct the same native gestures and tune the same controls while the face stays loaded. Pause to hold a pose, capture a PNG or make a detailed set. **Restore** brings back the initial dials. Changes there travel in the captured ZIP’s identity recipe.

### Direct a reaction

Under **Motion → Reactions**, try **A familiar voice**. The eyes orient toward the speaker. A nod follows, then an uneven smile. Try switching the second layer to **Doubt**. Use **Mild** or **Strong**, fine-tune **Strength**, then expand the timing under either layer. Each starts at a frame between 0 and 72 at 24 fps. **Speed** changes just that layer. **Replay mix** acts again from the current idle. **Replay** at the top resets the entire performance. **Clear** returns to natural idle as the muscles settle.

**Watch four faces → Try a mix** stages a repeatable eight-second take from a settled idle. Pause, move through the frames and save it or print a pose sheet. In the editor, save a recipe to retain the mix with one character. Record a take to reuse it on another. The detailed simulation's Motion panel can also play the current mix or audition a single response.

| Group | Names for a recipe or the command line |
| --- | --- |
| Emotion | `smile`, `laugh`, `wonder`, `surprise`, `shy`, `sad`, `concern`, `angry`, `disgust`, `doubt`, `focus`, `relaxed` |
| Response | `lookedAt`, `spokenTo`, `touched`, `startled` |
| Environment | `light`, `cold`, `wind`, `rain`, `heat`, `smoke`, `noise` |

```sh
npm run references -- --preset Vale --motion seed=8620,offset=5 \
  --reaction spokenTo:95:3,smile:93:18:83 --frames 0,14,32,54 --out exports/hello
```

Each item uses `name:strength:frame:speed`. Give one or two names. Optional values are integer percentages for strength (0–150) and speed (65–160), with the start frame between them. The default is 88% at frame 6 for the first layer and frame 18 for the second at 100% speed. Reactions describe what the actor does in response. Bright light drives the pupil reflex. Wind bends hair and rain briefly darkens strands. No audio or particle effects are added.

The controls store `motion.reactions` on a recipe or take. **How to save and share → Save preset library** exports the complete `hapa-nobody/reactions@1` vocabulary with a Hapa Embody `feel` hint per preset. For each beat, read `at`, `attack`, `hold` and `release` in seconds. Each drive is a target for the original muscle, eyelid, gaze or posture controller. Pairs are anatomical left then right. The source filters, age response and joint limits run after mixing. When transferring a performance use **Motion data** for the actual sampled result. An imported file may select known presets but cannot supply arbitrary controller code.

### Pull expression references from motion

Choose **Pose sheet** in a take or comparison. Load a saved take first for identical cues across several people. Otherwise a comparison starts a fresh idle with the settings of the leading actor. Each row represents one person. The first recipe supplies the camera and light. The take sets everyone's age.

In **Record a take** or a timed comparison, drag the timeline and choose **Mark frame** to keep a blink or a look. Mark up to eight frames for one person or five across a group. Click the numbered × to remove a mark. **Pose sheet** uses the order you picked. Choosing a different take clears the marks. If you leave the selection empty, the app finds four poses.

**Find expressions** samples the actual head, eyes, jaw, breathing and muscle movement. It selects four distinct moments including the initial frame and reserves a response for each cue. **Even spacing** distributes the frames through the clip. For exact choices, enter zero-based frame numbers separated by commas and press **Render frames**. Use up to eight for one person or five per row for a cast. Frame 24 is one second into the clip. A four-second take ends at 95.

**Save poses ZIP** includes the identity or lineup, take, camera setup, captioned sheet, individual PNGs and a manifest mapping each image to its frame. For the same sheet again, keep the same version and use the frame numbers recorded under `moments`.

### Use the movements in another rig

Choose **Motion data** in a take or timed comparison. A pose pack also includes `motion-curves.json`. A take is short and replays in Nobody. Curves carry the evaluated controller outputs for another application to read. Both omit the face label, proportions, reference pixels, fingerprints and record IDs. Keep the recipe separately if you want the same character.

The schema is `hapa-nobody/motion-curves@1`. Index each track’s `values` by zero-based frame. Its time is `frame / fps` in seconds. The first sample is the same frame zero shown by the take player. Each of the 63 tracks declares a unit. Values are rounded to six decimal places. `cues` holds the scheduled action onsets. The tracks include the body’s response and spontaneous movements between those cues.

| Tracks | Reading |
| --- | --- |
| `head.yaw`, `head.pitch`, `head.roll`, `head.x`, `head.y`, `head.z` | Degrees and millimetres relative to rest. +X is the person’s left, +Y up, +Z forward. For the original rotation convention see `src/studio/rig.ts`. |
| `eye.closure.left`, `eye.closure.right` | Zero open, one shut. Sides are anatomical. Eye yaw and pitch are head-local degrees. Individual lid displacements and pupil radius use millimetres. |
| `jaw.open`, `jaw.left`, `mouth.pressure`, `tongue.retract`, `throat.swallow` | Jaw angle in degrees, lateral travel in millimetres, and fractional controls. |
| `muscle.lipCornerPull.left` and 33 other muscle tracks | Drives before tissue simulation, with the Turkish source name and the action-unit number used in the original. Two separate brow drives share AU4. Scale these to match your own rig. |
| `breath.fill`, `breath.flow`, `chest.lift`, `shoulder.lift.left`, `shoulder.lift.right` | Relative fullness, flow per second, chest and shoulder displacement in millimetres. A sigh can push fullness above one. |

For example, read a frame in a JavaScript tool with the following code.

```js
const frame = 37
const timeSeconds = frame / clip.fps
const leftBlink = clip.tracks['eye.closure.left'].values[frame]
const jawRadians = clip.tracks['jaw.open'].values[frame] * Math.PI / 180
```

The file contains performance signals. Each target rig needs its own mapping. It contains no vertex cache or freehand touch recording. Use **Save take** for a file you can load back into Studio.

### Send a take to the detailed face

In **Record a take** or a finished **Pose sheet**, expand **Send to simulation**. For a group, select one person. Click **Launch WebGPU** once. The new tab opens with the take already in **Motion**. The take age, the first recipe’s framing and the frame order from the sheet travel with that person. The URL fragment includes the resolved face and performance controls. It excludes the label, sources and record IDs. You can keep the lightweight sheet open and close each heavy tab before choosing another face. If the browser updates just the fragment of a link in the same tab, the scene stays loaded until you choose **Load linked face**. **Keep current face** restores the original URL.

**Detailed poses ZIP** uses the Studio camera and light. Leave the frames blank for four automatic expressions or enter one to eight distinct, zero-based frames in display order. For example, `37,0,22,90` starts the sheet with the laugh. The solver always runs forward. At each requested moment it holds the pose to accumulate 4, 12 or 32 lighting samples at the requested 384, 640 or 1024 px width. Use **Open simulation** in Studio to change samples and quality before recording. The downloaded archive contains numbered PNGs, the sheet, take, resolved identity, setup and frame manifest. Reopen the manifest or identity in Studio to edit the face and load the take separately to replay the performance. This path does not require a video encoder.

### Film the detailed face

In **Open simulation → Motion**, choose **Load take**, select a saved `.nobody-take.json` and press **Export WebM**. One silent track runs at 24 fps and 512 × 640. With no file, the button records a four-second idle using the current dials and age. With a file, the age, motion seed, dials, duration and cues come from that take. **Clear** switches back to the live settings.

**Studio camera & light** applies the launch recipe's framing and lighting. The camera stays fixed while the head moves. **Live viewer camera & light** records from the angle you have chosen in the simulation. The fixed 120 Hz controller drives the same movement as in Studio. The detailed skin responds physically and is allowed to settle before frame one. Hair, light, previous scene interaction and GPU timing can change pixels. The clip starts from the seeded performance, so it does not record freehand mouse input or copy a paused frame. The worker encodes one frame at a time. It pauses live interaction during the export and restores the live age and controls afterward. **Cancel** or hide the page to interrupt it. A WebCodecs VP8 encoder in a dedicated worker is required. If it is unavailable, use the Studio animated PNG or save a detailed still.

## What each dial changes

| Control | Values and behavior |
| --- | --- |
| Seed | 0–999999. Reuse it for the same procedural choices. A name never drives the face. **New** creates a new ID and seed and retains trims and references. If variation was zero, New raises it to 50%. |
| Seed variation | 0–100%. Zero suppresses random changes to shape and complexion. Fine surface grain and simulation details still use the seed. |
| Reference influence | 0–100%. Blends the fit into features observed by active references. Unmeasured features keep their seeded values. |
| Shape | Ten trims from −100 to 100. A zero trim keeps the current blend. The endpoints reach the allowed extremes. Hover for the combined value. |
| Additional features | Seven independent trims from −100 to 100 control the temples, outer brow lift, nose tip, cheekbones, jaw angle, chin width and ear projection. |
| Appearance | Pigment and flush from −100 to 100, four iris colors and six hair tones including Original. |
| Grooming | Hair length 8–140%, stubble length 0–160% and brow thickness 35–135%. 100% retains the age-specific strand settings. The growth pattern and follicle maps stay in place. The animated CPU portrait approximates rooted strands. Neutral legacy stills retain their earlier masks until you adjust grooming. The simulation keeps the native strand shading and greying. |
| Camera | Age 8–90, horizontal turn ±180°, tilt ±40°, zoom 75–150%, lens 35–180 mm or orthographic. |
| Light | Direction ±180°, elevation −30° to 85°, fill 0–100%. |
| Surface | Portrait, clay, wire, depth or camera-space normals. Slate, paper or transparent background. Depth is a normalized visual guide. Normals and depth are 8-bit previews with antialiased edges. |
| Output | 4∶5 portraits, target widths 384, 640 or 1024 px. A whole sheet fits within 4,096 px per edge and 12 million pixels including captions. Check actual dimensions in Sheet. |

## Reuse the same direction across a cast

Use **Sheet → Save setup**. Open another identity, then **Sheet → Load setup**. The new face keeps its own seed, appearance, measurements and simulation quality. The setup replaces its view, including age, light, finish and shot list.

- **Turnaround** and **Lighting study** take one to five angles in the given order. The former turns the camera, the latter moves the key.
- **Age progression** holds the camera fixed for one to five ages. **Ages × angles** makes one row per age, up to 25 images.
- **Seed variations** compares two to eight consecutive seeds. Select a different seed thumbnail to create an editable identity from it.
- **Sheet → Compare saved faces** adds one to four recipes beside the current face. Use one pose or all turn angles. Everyone uses the first recipe’s camera, finish, light and age unless **Keep each face’s saved age** is on. Captions identify people by number. The preview and ZIP map numbers to names. **Open recipe** on `lineup.nobody.json` recreates the comparison without changing the face on your desk.

The **Head surface** OBJ uses metres, +Y up and +Z forward. It contains the neutral preview surface at the selected age. It leaves out eyeballs, strand hair, textures, rig and expressions. Use it for blocking or sculpting.

## Detailed captures

Choose **Open simulation**. The default uses reduced settings with two compute workers. Full detail can use more memory and workers. Select 4, 12 or 32 samples per still. The choices carry into **Save recipe**. Launch requires a WebGPU-capable browser and hardware. Close a finished simulation tab before opening another on a memory-constrained machine.

- **Save frame PNG** takes the live viewer image without controls.
- After age data loads, the **angles ZIP** or **lights ZIP** button freezes one expression at the current age. All views reuse the loaded scene. Cancel stops the series and releases it back to the viewer.
- A lighting setup varies the light. Other layouts use the turn angles at the current age. Use Studio for age and seed sweeps. The detailed series uses its own skin, hair, lighting model and background. Orthographic framing is approximated from four metres. Individual detailed PNGs keep the requested width even if the contact sheet must shrink.
- Unzip the set. **Open recipe** accepts either `manifest.json` or `identity.nobody.json` from a detailed set. It creates an editable capture with its own ID, exact resolved trims, zero variation, the visible age, camera and sampling settings. It excludes the original label and reference records. Keep the original recipe for the weight controls. Live expression, blink, gaze, physics and exact GPU pixels can vary between runs.

## Run from a terminal

These commands use the same CPU renderer as Studio. Each `--out` expects a new directory. `--check` validates and prints the planned settings without building the mesh or writing output.

```sh
node tools/reference.mjs --preset Rowan --out exports/rowan
node tools/reference.mjs --preset Vale --out exports/vale

# Reuse a camera, change the person and request a nine-tile study.
node tools/reference.mjs --input exports/vale/identity.nobody.json \
  --setup exports/rowan/setup.nobody-shots.json --layout matrix \
  --angles=-90,0,90 --ages 24,48,72 --size 640 --out exports/ages

# Generate three variations from one face, keeping the original grooming.
npm run references -- --preset Vale --cast-seed 117 --spread 85 --keep grooming --out exports/cast

# Author a new identity with a different idle and sculpted features.
npm run references -- --preset Sen --traits arch=40,tip=-23 --groom scalp=36,stubble=0 \
  --style Listening --motion seed=482,offset=6,attention=128 --out exports/listener

# Reuse a saved Studio take across that cast. Omit --frames for automatic selection.
npm run references -- --input exports/cast/lineup.nobody.json --take my.nobody-take.json \
  --frames 0,22,37,70 --size 384 --out exports/expressions

# Compare two saved people at the same age and under the same light.
node tools/reference.mjs --input exports/rowan/identity.nobody.json \
  --compare exports/vale/identity.nobody.json --turns \
  --angles=-45,0,45 --age 35 --out exports/cast

# Make a new identity. Remove --check and add --out exports/next to render.
node tools/reference.mjs --input exports/rowan/identity.nobody.json \
  --duplicate --name River --seed 259 --variation 47 --shape jaw=25,chin=-18 \
  --iris brown --hair chestnut --finish clay --lens 0 --check

node tools/reference.mjs --resume exports/cast
node tools/reference.mjs --help
```

Repeat `--compare FILE` up to four times. Use `--own-ages` to keep individual ages. A single-face job also writes `portrait.png` and `surface.obj`. The terminal stores `--quality` and `--samples` in the recipe for the next WebGPU launch. It never starts a browser.

Each run writes its recipe or lineup first. After interruption, `--resume DIR` re-renders from that saved file, verifies existing files byte for byte, writes missing files and refuses conflicting ones. Keep the same checkout and Node version for strict replay. If the initial recipe itself is missing or corrupt, start in a new directory from a known good copy.

## Privacy and formats

Input images stay in the local marking session. Closing it releases the canvases. An identity contains the image SHA-256, normalized ratios, age, weight and record IDs. A lineup contains every participating recipe. Treat these files and their ZIPs as personal data when based on a real subject. Share only the intended deliverables. Avoid committing downloads. Local work belongs under `references/`, `private/` or `exports/`.

| File | Contents |
| --- | --- |
| `identity.nobody.json` | `hapa-nobody/identity@1`, or `@2` for optional motion, additional features, grooming, hair tone, detailed options and tenth-precision capture values. Both versions open in Studio and the CLI. |
| `*.nobody-take.json` | `hapa-nobody/take@1` with fixed behavior seed, age, two optional native actions, dials and length. No source or subject measurements. |
| `setup.nobody-shots.json` | `hapa-nobody/shots@1` with view and sheet settings only. |
| `lineup.nobody.json` | `hapa-nobody/lineup@1` ordered recipes and age/pose choices. Repeated IDs can represent different revisions. |
| `motion-curves.json` | Timed pose exports include 63 named controller tracks for retargeting. See [Use the movements in another rig](#use-the-movements-in-another-rig). |
| `credits.md` | Each ZIP and command-line export includes Ediz Ege Mercan’s links, all upstream credits, the MIT license and third-party notices. |
| `manifest.json` | A list of resolved frames and their positions in the sheet for Studio. Pose sheets use `hapa-nobody/pose-sheet@1` and store exact moments at 24 fps. Detailed captures use `hapa-nobody/detail@2` with an embedded replay recipe. |

Simulation links include bounded camera and resolved face parameters. They omit photos, original IDs, names, source hashes and landmark measurements. Treat the parameters themselves as identifying if relevant. The original viewer may cache startup data in IndexedDB. Custom faces bypass the large derived cache to prevent cross-identity reuse and per-person disk growth. They still incur a full simulation startup per new face.

## How the two renderers connect

The original [Nobody](https://github.com/EddizEge/nobody) by Ediz Ege Mercan encodes measurements of a single fictional man at ages 8, 24, 58 and 90. His input portraits and the tools that generated the measurement tables are absent. This adaptation works within that mesh. It cannot reconstruct an arbitrary portrait, swap the skull topology or derive a new expression rig from a reference.

### Why opening a face was expensive

The original page builds its data on the visitor’s machine. At startup it compiles WebGPU pipelines while workers prepare the subdivided skin, pores, cloth, hair and age data. The upstream reference run describes 197,162 hairs and a 51,855-tetrahedron tissue model. A quality switch can lower the cost of drawing each frame while leaving much of this startup work in place.

Studio moves geometry preparation to build time. Its roughly 1.6 MB HTML contains its own mesh, renderer and motion responses. The separate WebGPU viewer carries the simulation. Neither choosing a seed nor fitting a reference opens that viewer. A CLI render constructs its mesh once per job, including a whole lineup. A detailed set reuses one loaded face, worker and GPU buffers to vary camera or light. Changing the underlying face still requires a new simulation launch.

### How the face moves

Both pages run the original 120 Hz behavior and gaze controllers. In Studio, 17 paired muscle responses drive the proxy mesh. Jaw angles, lateral displacement, pressure, swallowing, independent eyelid paths and eye rotations are layered onto the posed head. The neck blends toward the shoulders during head movement. The full simulation retains its tissue solver, strand hair, skin and physical tools. The quick path approximates contact, skin, lighting and hair. It cannot reproduce all of the full solver’s nonlinear combinations.

The generated motion data is an application asset derived from the same licensed tables as the high-detail renderer. Run `node tools/bake-motion.mjs` after changes to the solver, proxy, muscle order or measured poses. It performs bounded offline solves and resamples the eyelid path at each age anchor. Ordinary builds reuse the checked-in data. Neutral shots bypass motion and retain their original deterministic path.

### Where to change behavior

| Source | Responsibility |
| --- | --- |
| `src/identity/recipe.ts` and `reference.ts` | Validate portable inputs and issue IDs independently of names and seeds. Fit bounded, weighted proportions against the age-specific model. Blend each observed axis with the seed, then apply its manual trim. |
| `src/identity/shape.ts`, `src/kafes/kafa.ts` and `src/yas/` | Apply a smooth position-based displacement to the 58-year rest surface and scale it with the age field. Protect eye contact and the neck seam. Preserve topology, UV assignments and the original `Kisi.ad` lookup key. |
| `tools/model.mjs`, `tools/occlusion.mjs` and `vite.config.ts` | At build time pack the existing 27,841-vertex proxy, three age deltas, masks and occlusion. Store coordinates in 0.01 mm units and embed the compressed data in Studio. |
| `src/identity/motion.ts`, `src/motion/` and `src/sayfa/hal.ts` | Validate motion settings and portable takes. Run the native actor and apply the chosen dials after age interpolation. |
| `src/identity/cast.ts`, `traits.ts` and `src/studio/fibers.ts` | Generate independent alternatives, control sculpt and grooming, and attach preview strands to moving triangles. |
| `src/motion/poses.ts`, `src/motion/launch.ts` and `src/studio/pose-print.ts` | Sample the performance clock, select expressions and reproduce timed sheets in both the editor and CLI. |
| `src/studio/rig.ts`, `mouth.ts` and `tools/bake-motion.mjs` | Calibrate and apply lightweight 3D facial responses and mouth geometry. |
| `src/studio/` and `tools/reference.mjs` | Reuse the CPU projection, rasterizer, materials, captions, shot planning and export geometry in the browser and CLI. |
| `src/sayfa/`, `src/cizici/`, `src/kil/` and `src/doku/` | Send validated inputs to the scene and compute workers. The detailed path uses the 165,855-vertex head, original simulation, strand shading and multisampled captures. Restore live drawing after the series. |

For a new base family, acquire a permitted multi-view portrait set and calibrated landmarks, refit the neutral head and age deltas, then recalibrate eyes, lips, hair roots, masks and expressions together. The current fitted traits remain constraints even at extreme dial settings. `node tools/calibration.mjs` prints the landmark basis for the current template. It is useful for checking `src/identity/basis.ts` after geometry changes.

For a new local shape control, start with a bounded displacement in `src/identity/shape.ts`. Give it a separate named seed stream. Define how older recipes acquire a neutral value before changing the required shape keys. If a reference can constrain the control, add its basis points, projection and fit test. Check the age anchors, extreme trims, UV seams, eyelids and mouth in both renderers. Adding a camera setup needs only the shot presets and UI selector.

### Verification

Run `npm run typecheck`, `npm test` and `npm run build`. The tests compare proxy vertices with their corresponding full-head vertices across presets and ages, with a 0.02 mm tolerance. That tolerance describes packing and deformation at shared points only. It says nothing about unsampled surface detail or portrait likeness.

For browser changes, open the built files offline. Check a reference fit, save and reopen, export a sheet and compare with the CLI. For renderer changes, also exercise a custom face, cancellation, resizing and a subsequent live capture on WebGPU hardware. On the development Mac, a local Chromium run showed the first Studio portrait and five thumbnails in about 0.3 seconds with no simulation workers. Detailed lighting took about 7–12 seconds to appear in two example runs. A five-view set took about three more seconds after warmup at 32 samples. The inputs for these checks were synthetic. Resemblance to real people has not been evaluated. Startup depends on browser, hardware, cache state, viewport and concurrent load.
