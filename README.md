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

## The grounds

| Place | What is there |
| --- | --- |
| Courtyard | Sandstone slabs, a stone rangoli medallion, a bell frame with three brass bells, benches, covered side walks with hanging brass lamps |
| Lamp Hall | Carved pillars, a coffered ceiling, five threshold diyas that light one by one, a five-tier shrine lamp, marigold garlands, an incense burner, a meditation mat, the altar with its offering of marigolds |
| Flower Garden | Bell pavilion with a bronze bell and rope, flower beds, stepping stones, an offering pedestal, a wish line strung under the banyan |
| Lotus Pool | Raised stone tank with real planar reflection, lily pads, lotus flowers, reeds, ripples, a basket of clay lamps and a backless bench at the north shore |
| Hill Terrace | Stair behind the hall, balustrade, lamp pillars, a carved stone seat, layered dusk ridges and village lights below |

Either side walk runs around the hall to the stair at the back.

## What you can do

| Where | Action |
| --- | --- |
| Courtyard | Chime the eave bells · sit on a bench |
| Lamp Hall | Light the lamps · light incense · lay marigolds at the shrine · sit and meditate on the mat |
| Flower Garden | Ring the temple bell · offer flowers · tie a wish ribbon on the banyan |
| Lotus Pool | Touch the water · float a clay lamp · sit on the pool bench |
| Hill Terrace | Pause at the rail · sit on the stone seat · wave at the valley lights |
| Anywhere | Namaste |

The bell, the eave bells, the singing bowl, the water, the incense and the footsteps
are all synthesised in the page.

## Camera

The third-person camera keeps itself clear of the visitor's head:

- Colliders carry the height they block, so a knee-high balustrade, a kerb or a stair
  cheek never drags the view in. Only something the camera would actually pass through
  stops it.
- The distance never drops below 2.7 m; when the visitor's back is against a wall or a
  pillar the camera looks for room around them and lifts over the obstruction.
- Default distance is 5.2 m, adjustable with pinching, the wheel, or the + / − buttons.

## Files

| File | Contents |
| --- | --- |
| `index.html` / `style.css` | English UI, start card, dial, action button, namaste button, camera buttons, help sheet, pause dialog |
| `app.js` | Renderer, third-person camera and its occlusion handling, touch/keyboard controls, zoom, actions and poses, the meditation aura, adaptive quality |
| `world.js` | Sky, ridges, courtyard, temple, colonnade, bell frame, bell garden, wish line, lotus tank, terrace, the ritual props and their animation, collision grid and A* |
| `visitor.js` | The chibi visitor: rig, walk cycle, reaching and sitting poses |
| `textures.js` | Procedural canvas textures (stone, paving, marble, wood, grass, water, sprites) |
| `audio.js` | Synthesised bell, eave bells, singing bowl, water, incense, footsteps, flame and evening air |
| `three.module.js` | three.js r170 |

## Notes

- The temple is an original design inspired by South Indian courtyard temples; it does
  not reproduce a specific monument or its deities.
- No accounts, no storage: state lives for the session only.
- Tested in headless Chromium at 390×844 (portrait): every device can be reached by
  walking, fires its animation and sound, and the console stays clean. Physical iPhone
  touch, pinch and audio output are not yet verified.
- Build `b19`. Module imports carry `?v=b19` so browsers pick up a new version.
