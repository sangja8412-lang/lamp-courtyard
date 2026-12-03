# Lamp Courtyard

A quiet dusk walk through a courtyard temple. Built with Three.js and no external assets — every stone, flower, flame and bell tone is generated in the page.

**Live:** https://sangja8412-lang.github.io/lamp-courtyard/

## Walk

- **Dial (bottom left)** — hold to walk.
- **Drag the view** — look around while walking; the camera drifts back behind you when you let go.
- **Tap the ground** — the visitor walks there on its own path.
- **Gold button (bottom right)** — offers what is nearby. Press it and the character walks over and does the thing: pull the bell rope, lay flowers in the bowl, reach into the lamp and light it, touch the lotus water, sit on the bench, or pause at the terrace.

## The grounds
| Place | What is there |
| --- | --- |
| Courtyard | Sandstone slabs, a stone rangoli medallion, benches, covered side walks with hanging brass lamps |
| Lamp Hall | Carved pillars, a coffered ceiling, five threshold diyas that light one by one, a five-tier shrine lamp, marigold garlands |
| Flower Garden | Bell pavilion with a bronze bell and rope, flower beds, stepping stones, an offering pedestal |
| Lotus Pool | Raised stone tank with real planar reflection, lily pads, lotus flowers, reeds, ripples |
| Hill Terrace | Stair behind the hall, balustrade, lamp pillars, layered dusk ridges and village lights below |

Either side walk runs around the hall to the stair at the back.

## Files

| File | Contents |
| --- | --- |
| `index.html` / `style.css` | English UI, start card, dial, action button, help sheet, pause dialog |
| `app.js` | Renderer, third-person camera, touch and keyboard controls, actions, adaptive quality |
| `world.js` | Sky, ridges, courtyard, temple, colonnade, bell garden, lotus tank, terrace, paths, collision grid and A* |
| `visitor.js` | The chibi visitor: rig, walk cycle, reaching poses |
| `textures.js` | Procedural canvas textures |
| `audio.js` | Synthesised bell, water, footsteps and flame |
| `three.module.js` | three.js r170 |
## Notes

- The temple is an original design inspired by South Indian courtyard temples; it does not reproduce a specific monument or its deities.
- No accounts, no storage: state lives for the session only.
- Tested in headless Chromium at 390×844 (portrait): the full route completes and the console stays clean. Physical iPhone touch and audio output are not yet verified.


