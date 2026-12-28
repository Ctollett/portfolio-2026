# Isolate: product images

**Direction:** abstract products from an alien 1970s or 80s catalogue. Each
image is one sculptural object of unknown purpose, shot like a product: alone,
centred on a stark, seamless pure white background, like a vintage studio
product shot, with bright even light and a small contact shadow. The material does the talking: quilted, flocked, ribbed,
knitted, foamed, moulded. The colour is primary red, yellow or blue,
slightly faded like old catalogue film. Hints of function that don't add up,
like a port, a grille, a single button or a handle in the wrong place, make
it feel like a product rather than an artwork.

Reference: `inspiration/product.png` (soft sculptural objects in a book
spread). Inspiration only, not a target and not cleared.

## How to run

- Square (`--ar 1:1`): the plates in the grid are square.
- Each prompt below is one batch of up to 4 permutations (`{a, b, c, d}`),
  with no commas inside an item. Larger batches failed before.
- Aim for 30 keepers: about 8 red, 8 yellow, 8 blue and 6 mixed. Drop them
  in `public/isolate/originals/<set>/` and I'll crop, name and wire them in.
- If `--v 7` fails, try `--v 6.1`.

**Shared ending** (already in every prompt below):
`single abstract sculptural product of unknown purpose, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s product catalogue photograph, faded film colour, fine analog grain, tactile material texture --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette`

## Red

```
{quilted red nylon pod with three swollen lobes and a stitched seam, glossy red moulded plastic dome with one round port near the base, red flocked foam ring with a soft notch cut from one side, ribbed red rubber cushion with a short chrome stub}, single abstract sculptural product of unknown purpose, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s product catalogue photograph, faded film colour, fine analog grain, tactile material texture --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette
```

```
{red terry cloth blob folded over itself like a closed mouth, red lacquered wooden capsule split by a thin brass groove, stack of three soft red vinyl discs with perforated holes, red knitted wool sack holding an unseen rigid shape}, single abstract sculptural product of unknown purpose, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s product catalogue photograph, faded film colour, fine analog grain, tactile material texture --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette
```

## Yellow

```
{yellow padded leather wedge with deep button tufting, yellow translucent resin lozenge with a single black switch, yellow corduroy bolster bent into a loose S, yellow foam pebble pierced by a narrow tunnel}, single abstract sculptural product of unknown purpose, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s product catalogue photograph, faded film colour, fine analog grain, tactile material texture --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette
```

```
{yellow chenille cone with a flattened top and fringed hem, yellow moulded plastic shell with a fine speaker grille on one face, yellow quilted satin crescent with piped edges, yellow rubber bellows tube coiled on itself}, single abstract sculptural product of unknown purpose, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s product catalogue photograph, faded film colour, fine analog grain, tactile material texture --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette
```

## Blue

```
{blue inflated vinyl pillow pinched at the centre like a bow, blue felted wool egg with a small recessed dial, blue ribbed silicone saddle shape with a slot along its spine, blue mohair cushion with long soft pile}, single abstract sculptural product of unknown purpose, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s product catalogue photograph, faded film colour, fine analog grain, tactile material texture --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette
```

```
{blue enamelled metal bean with a single rubber foot, blue quilted nylon tube folded into a loop, blue sponge block carved into soft terraced steps, blue glazed ceramic object like a closed flower with a small vent}, single abstract sculptural product of unknown purpose, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s product catalogue photograph, faded film colour, fine analog grain, tactile material texture --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette
```

## Mixed primaries

```
{red foam sphere resting in a yellow padded cradle, blue knitted sleeve pulled halfway over a yellow plastic cylinder, yellow quilted disc with a red rubber knob at its centre, three stacked rounded blocks in red yellow and blue flock}, single abstract sculptural product of unknown purpose, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s product catalogue photograph, faded film colour, fine analog grain, tactile material texture --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette
```

```
{blue vinyl pod with a red zip running around its middle, yellow terry cloth ring threaded on a blue plastic rod, red ribbed dome under a clear blue acrylic cap, soft yellow wedge with a row of blue rubber studs}, single abstract sculptural product of unknown purpose, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s product catalogue photograph, faded film colour, fine analog grain, tactile material texture --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette
```

## Notes

- If the objects come out too clean or digital, add `photographed on film, slight colour cast` before the `--ar`.
- If they read as art rather than products, lean on the function hints: port, grille, switch, dial, stud, zip.
- The entries (`entries.ts`) will need rewriting for products once the
  images are chosen: catalogue copy for objects nobody can name.

---

## Round 2: more alien, still a product

**What changed:** the first round sometimes landed on real things (a towel,
an armchair). These push the forms further from anything nameable, and
anchor them as manufactured goods with the parts real products have: a
power cord, rubber feet, a parting line, a battery hatch, a carry handle, a
hang tab. The strange form says "alien" and the parts say "product".

**Shared ending for this round** (already in each prompt):
`single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth`

### Red

```
{red moulded plastic organ shape with a coiled power cord and three rubber feet, red flocked teardrop that splits open along a chrome hinge, red ribbed bellows housing with a single amber indicator lamp, red soft vinyl lung shape with a carry handle stitched across the top}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth
```

```
{red enamelled steel object like a folded leaf with a recessed toggle switch, red quilted nylon housing shaped like a kidney with a zipped access panel, red injection moulded cluster of four soft bulbs joined at a central valve, red textured rubber dome with a ring of tiny perforations and a power cord}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth
```

### Yellow

```
{yellow glossy plastic object shaped like a seed pod with a sliding battery hatch underneath, yellow felt covered spiral with a chrome socket at its centre, yellow translucent jelly-like cube with a sealed metal port and a short cable, yellow foam saddle with two finger holes and a rubber strap}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth
```

```
{yellow ribbed plastic shell like a curled tongue with a grille along its edge, yellow padded vinyl object with three stubby legs and a hang tab, yellow moulded tray with an unexplained pattern of shallow wells and a lid hinged open, yellow terry covered horseshoe form with a single push button}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth
```

### Blue

```
{blue soft rubber object like a closed eyelid with a recessed dial, blue flocked tube knotted once with a plug at each end, blue glossy plastic pebble split into nesting halves with a coiled cord between them, blue quilted dome with a ring of brass eyelets around its base}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth
```

```
{blue injection moulded antler shape with rubber feet and a charging port, blue ribbed silicone pouch holding a hard unseen core with a pull tab, blue anodised aluminium ovoid with a single recessed lamp and vent slots, blue foam block pressed into the shape of an absent object}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth
```

### Mixed primaries

```
{yellow plastic body with a red flocked crest and a blue rubber foot, blue quilted pod clipped into a red moulded cradle with a yellow cord, red sphere half sunk into a yellow padded collar with a blue push button, three soft forms in red yellow and blue plugged into one another by short cables}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth
```

```
{red ribbed handset shaped like a bone resting in a blue moulded cradle, yellow translucent visor shell over a blue felt interior, blue terry wrapped ring with a red rubber valve and a yellow cap, red glossy plastic stack of three uneven discs with a yellow indicator lamp}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth
```

**If they drift:** too toy-like, add `serious consumer electronics`. Too
sculptural, lean on the parts (cord, feet, hatch). Too real, swap the base
shape for a body part or a natural form (organ, seed pod, eyelid, antler),
which is what makes these unplaceable.

### Green (round 2 format)

A clear, saturated grass green, not olive or avocado, so it holds its own
next to the primaries.

```
{bright green moulded plastic object shaped like a curled leaf bud with a recessed charging port, green flocked heart-shaped housing with a single chrome toggle, green ribbed rubber gourd with a coiled cord and two rubber feet, green padded vinyl form like a folded wing with a carry strap}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable, saturated grass green --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth, olive, khaki
```

```
{green translucent resin bulb with a sealed brass valve at its neck, green quilted nylon pod shaped like a pea pod with a zip along its seam, green glossy plastic object like a closed snail shell with a speaker grille, green felt covered cone with a single indicator lamp at its tip}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable, saturated grass green --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth, olive, khaki
```

```
{green soft silicone object like a sprouting tuber with three short nubs and a socket, green terry covered ring threaded on a chrome rod with a push button, green enamelled metal capsule with vent slots and a rubber foot, green foam form like a molar tooth with a slot cut into its crown}, single unidentifiable consumer product, manufactured object, visible parting line and fine seams, centred on a stark seamless pure white background, bright even studio light, small soft contact shadow, 1970s industrial design catalogue photograph, faded film colour, fine analog grain, tactile material texture, uncanny but believable, saturated grass green --ar 1:1 --style raw --v 7 --no text, logo, label, lettering, hands, people, room, props, pattern background, gradient background, beige background, cream background, coloured background, vignette, toy, sculpture plinth, olive, khaki
```
