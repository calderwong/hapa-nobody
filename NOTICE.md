# Hapa Nobody

> **Original work · [Nobody](https://github.com/EddizEge/nobody) by [Ediz Ege Mercan](https://github.com/EddizEge)**<br>
> [Meet him](https://lab.edizegemercan.com/play/nobody/) · [Watch the film](https://lab.edizegemercan.com/posts/nobody/#film) · [Read the article](https://lab.edizegemercan.com/posts/nobody/) · [Upstream credits](https://github.com/EddizEge/nobody#credits)<br>
> Mercan directed the original and credits Claude Opus 5.6 in Claude Code for the code and
> measurement scripts. The measurements come from Gemini portraits of one fictional person
> at 8, 24, 58 and 90. His research credits include Paul Ekman and Wallace Friesen’s
> Facial Action Coding System. [Read the complete credits offline](NOTICE.md#credits).

**Adapted** for Hapa Nobody.
Copyright © 2026 Ediz Ege Mercan. The [MIT license](LICENSE), [third-party notices](THIRD_PARTY_NOTICES.md),
measured tables and original research credits travel with this fork.

The [Hapa fork](https://github.com/calderwong/hapa-nobody) starts its work on repeatable reference
authoring at upstream revision `92cc8d2`. Changes for that work are attributed in the
[credit record](.hapa/credit.json) and Git history. Measurements and hardware timings in
the original article describe upstream work. This fork does not contain the original
portrait set or the tools used to fit it.

The following section retains the complete credits from the
[original README](https://github.com/EddizEge/nobody#credits).

## Credits

There are no libraries in the page, but the code stands on published work.

Code taken from, or closely following, published code. Their notices are in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md):

- **Eric Heitz, Jonathan Dupuy, Stephen Hill and David Neubelt**, *Real-Time Polygonal-Light Shading with Linearly Transformed Cosines* (SIGGRAPH 2016): the highlights of the studio lamps.
- **Mark Jarzynski and Marc Olano**, `pcg3d`, from *Hash Functions for GPU Rendering* (JCGT 2020).
- **Inigo Quilez**, noise with analytic derivatives and smooth minimum.

Small published functions and data:

- **Scott Prahl and Steven Jacques** (OMLC), the absorption of blood and melanin, from data by **W. B. Gratzer** and **N. Kollias**. **CIE**, the standard observer and daylight.
- **Tommy Ettinger**, `mulberry32` random numbers. **Melissa O'Neill**, the PCG hash. **Chris Wellons**, integer hashes.
- **Tom Duff and others**, *Building an Orthonormal Basis, Revisited* (JCGT 2017). **Christer Ericson**, the closest point on a triangle.
- **Paul Kellet**, the pink noise filter. **Andrew Simper**, the state variable filter.

Techniques:

- **Anka He Chen and others**, vertex block descent. **Huamin Wang**, Chebyshev acceleration. **Breannan Smith and others**, stable neo-Hookean flesh. **Paul Ekman and Wallace Friesen**, the Facial Action Coding System.
- **Paul Kubelka and Franz Munk**, the colour of layered materials. **Matt Jen-Yuan Chiang and others**, and **Eugene d'Eon and others**, light in hair, with a look at `pbrt`. **Alejandro Conty Estevez and Christopher Kulla**, the sheen of cloth.
- **Miles Macklin and Matthias Müller**, position based fluids. **Nadir Akinci and others**, surface tension. **Jihun Yu and Greg Turk**, stretched particles. **Nghia Truong and Cem Yuksel**, the narrow-range filter. **Morgan McGuire and others**, motion blur.
- **Edwin Catmull and Jim Clark**, subdivision surfaces. **Alex Vlachos and others**, curved triangles. **Thibault Tricard and others**, phasor noise. **G. A. V. Leaf and A. Glaskin**, the shape of a knitted loop.
- **Christian Sigg and Markus Hadwiger**, fast cubic filtering. **Jorge Jimenez**, the bloom and the sharp history filter. **Marco Salvi** and **Brian Karis**, temporal anti-aliasing. **Tomas Möller and Ben Trumbore**, rays against triangles.
- **Andrew Watson and John Yellott**, the size of the pupil. **Marcel Minnaert** and **Kees van den Doel**, the sound of bubbles.
