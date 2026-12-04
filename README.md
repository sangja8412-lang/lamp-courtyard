# Lamp Courtyard

A quiet dusk walk through a courtyard temple. Built with Three.js and no external
assets — every stone, flower, flame and bell tone is generated in the page.

**Live:** https://sangja8412-lang.github.io/lamp-courtyard/

## Walk

- **Dial (bottom left)** — hold to walk; the character keeps walking while you hold.
- **Drag the view** — look around while walking; the camera drifts back behind you when you let go.
- **Pinch** (two fingers) or the **+ / −** buttons on the right edge, or a mouse wheel — zoom between 3.2 m and 10.5 m.
- **Round arrow** under the zoom buttons — bring the view back behind the visitor at the normal distance.
- **Tap the ground** — the visitor walks there on its own path.
- **Gold button (bottom right)** — offers what is nearby. Press it and the character
  walks over and does the thing.
- **Namaste button** (beside the gold one) — joins the palms and bows, anywhere on the grounds.
- **Sit button** (the other small one) — sits the visitor down right where they stand:
  on a mat, a bench, the hall floor, the grass or the stone of a walk. Press it again,
  or walk, to get up.

## The grounds

| Place | What is there |
| --- | --- |
| Courtyard | Sandstone slabs, a stone rangoli medallion, a bell frame with three brass bells, two benches, covered side walks with hanging brass lamps and a bench in each |
| Lamp Hall | A wide pillared hall: carved pillars, a coffered ceiling, a stone arch and a gold mandala behind the shrine, brass vases of marigolds, an offering tray, lotus lamps, candle niches along both walls, garland swags, five threshold diyas, the five-tier shrine lamp, two incense consoles, two offering tables and six meditation mats |
| Flower Garden | Bell pavilion with a bronze bell and rope, flower beds, stepping stones, an offering pedestal, a wish line strung under the banyan, a stone seat among the flowers |
| Lotus Pool | Raised stone tank with real planar reflection, lily pads, lotus flowers, reeds, ripples, a basket of clay lamps, and a backless bench at both the north and the south shore |
| Hill Terrace | Stair behind the hall, balustrade, lamp pillars, a carved stone seat, a terrace bench, layered dusk ridges and village lights below |

Either side walk runs around the hall to the stair at the back.

## What you can do

| Where | Action |
| --- | --- |
| Courtyard | Chime the eave bells · sit on either bench · sit in either side walk · light incense by the range |
| Lamp Hall | Ring the door bells · light any of five lamps (the shrine and four stands) · light incense at either console · lay marigolds at the shrine or in either offering bowl · sit on any of six mats |
| Flower Garden | Ring the temple bell · offer flowers · tie a wish ribbon on the banyan · sit among the flowers |
| Prayer walk | Tie a wish ribbon on the line between two pillars of the east walk |
| Lotus Pool | Touch the water from three shores · float a clay lamp at three · sit on either pool bench |
| Hill Terrace | Pause at the rail · sit on the stone seat or the terrace bench · wave at the valley lights |
| Anywhere | Namaste · sit down where you are |

Nothing is single-use: every lamp, burner, offering bowl, mat and seat is its own
object, so several visitors can use the same place at the same time and each one
keeps its own state.

The bell, the eave bells, the singing bowl, the water, the incense and the footsteps
are all synthesised in the page.

## Camera

The third-person camera keeps itself clear of the visitor's head AND keeps still:

- Colliders carry the height they block, so a knee-high balustrade, a kerb or a stair
  cheek never drags the view in. Only something the camera would actually pass through
  stops it.
- The occlusion ray is marched continuously (about 0.16 m steps, then bisected), so the
  distance back moves smoothly instead of snapping between coarse slices.
- The side the camera steps to is kept with a margin: another direction has to be
  clearly better before the view swings over, so it cannot shuttle between a wall and
  the open floor beside it (the old "드드드득" shake).
- The distance, the lift over a crowded spot and the height of the focus point are all
  spring-smoothed, so steps, stairs and sitting down do not kick the view.
- The distance stays at 2.7 m or more while there is room behind you; in a walk too
  narrow for that — the 1.2 m lane between the hall and the lotus pool — it comes in
  to 0.95 m and rides up over your head rather than being pushed into the wall.
  Default is 5.2 m, adjustable with pinching, the wheel, or the + / − buttons.
- Roof slabs, cornices and the covered walks are solid to the camera even though
  nothing walks through them, and the smoothed position is checked along its own line
  every frame, so a fast drag can no longer carry the view through a wall.

## Files

| File | Contents |
| --- | --- |
| `index.html` / `style.css` | English UI, start card, dial, action button, namaste and sit buttons, camera buttons, help sheet, pause dialog |
| `app.js` | Renderer, third-person camera and its occlusion handling, touch/keyboard controls, zoom, actions and poses, the meditation aura, adaptive quality |
| `world.js` | Sky, ridges, courtyard, the lamp hall and its devices, colonnade, bell frame, bell garden, wish lines, lotus tank, benches, terrace, collision grid and A* |
| `visitor.js` | The chibi visitor: rig, walk cycle, reaching and sitting poses |
| `textures.js` | Procedural canvas textures (stone, paving, marble, wood, grass, water, sprites) |
| `audio.js` | Synthesised bell, eave bells, singing bowl, water, incense, footsteps, flame and evening air |
| `three.module.js` | three.js r170 |

## Notes

- The temple is an original design inspired by South Indian courtyard temples; it does
  not reproduce a specific monument or its deities.
- No accounts, no storage: state lives for the session only.
- Tested in headless Chromium at 390×844 (portrait): every station can be reached by
  walking from the start, fires its animation and sound, and the console stays clean.
  Physical iPhone touch, pinch and audio output are not yet verified.
- Build `b21`. Module imports carry `?v=b21` so browsers pick up a new version.
- Sitting poses: on the floor or a mat she settles cross-legged (knees low, shins
  tucked in), and on every bench, cushion and stone seat the hips rest on the
  seat with the knees out past its front edge. Sitting no longer swings the
  camera round to the back of the seat.
