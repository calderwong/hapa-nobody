# Hapa Nobody

[Source](https://github.com/calderwong/hapa-nobody) · [Upstream](https://github.com/EddizEge/nobody) · [Board binding](.hapa/board.json) · [Credits](NOTICE.md)

This is a static browser prototype. Keep the MIT license, upstream attribution and third-party notices.
Use the canonical Hapa fork and a named branch. Record relevant work in Quest Keeper and
push code and documentation together. Keep user inputs and generated references outside version control.

Start with the README. Most existing names and comments are Turkish. Preserve the original startup
path and the age anchors at 8, 24, 58 and 90. Treat `Kisi.ad` as a key into the existing measurement
tables. Keep a new identity's editable label separate. Preserve vertex order, UV seams, masks, eye
and mouth attachment points. Exercise the unchanged original and a non-default identity.

Install the locked development tools with `npm ci`. Run `npm run typecheck`, `npm test` and `npm run build`.
See [Reference Studio](docs/reference-studio.md) for file formats, calibration and browser checks.
Keep behavior tied to the original controller. Test actual blink, gesture, pose hold and
take playback across identities. Rebuild the generated motion library with
`node tools/bake-motion.mjs` when changing its source anatomy, channel order or solver.
Build and render are separate checks. The expensive WebGPU simulation opens only on explicit request.
Never infer a person's appearance from a name. Distinguish supplied measurements, procedural changes
and the original artist's fitted data. Retain only intentional, portable work products.
