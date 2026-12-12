# Lamp Courtyard

A quiet dusk walk through a courtyard temple. Built with Three.js and no external
assets — every stone, flower, flame and bell tone is generated in the page.

**Live:** https://sangja8412-lang.github.io/lamp-courtyard/

## Walk

- **Dial (bottom left)** — hold to walk; the character keeps walking while you hold.
- **Drag the view** — look around while walking; the camera drifts back behind you when you let go.
- **Pinch** (two fingers) or the **+ / −** buttons on the right edge, or a mouse wheel — zoom between 3.2 m and 10.5 m.
- **Round arrow** under the zoom buttons — bring the view back behind the visitor at the normal distance.
- **Eye button** (fourth in that column, and only while you are down by the water) —
  draws the view back to a boom over the lotus pool, wide lens, every stone of the
  rim in frame at once. Press it again, or walk off, to come back to your own eyes.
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
| Hill Terrace | Stair behind the hall, balustrade, lamp pillars, a carved stone seat, a terrace bench, and the whole sacred valley below: a glittering river, lamps along both banks, temple towers on the far shore and four ranges of peaks |
| The Sunset Tower | The old watchtower on the roof deck: seven stone tiers with a timber course at each floor and a post at each corner, a carved ledge at the lip of every tier, a lookout deck with a low parapet and timber rail posts, and a brass lantern burning at the top |
| Meadow Walk | Out of the courtyard's south corners: a paved path round a field of shrubs and stone lamps, a brook crossed on stepping stones at two places, a pipal rest on a round stone floor, a small field shrine with an offering bowl, and a bench at the far edge |

Either side walk runs around the hall to the stair at the back.

## What you can do

| Where | Action |
| --- | --- |
| Courtyard | Chime the eave bells · sit on either bench · sit in either side walk · light incense by the range |
| Lamp Hall | Ring the door bells · light any of five lamps (the shrine and four stands) · light incense at either console · lay marigolds at the shrine or in either offering bowl · sit on any of six mats |
| Flower Garden | Ring the temple bell · offer flowers · tie a wish ribbon on the banyan · sit among the flowers |
| Prayer walk | Tie a wish ribbon on the line between two pillars of the east walk |
| Lotus Pool | Touch the water from three shores · float a clay lamp at three · sit on either pool bench · **eye button**: see the whole pool at once |
| Hill Terrace | Pause at the rail · sit on the stone seat or the terrace bench · wave at the valley lights |
| The Tower | Climb it (seven shelves, hand over hand) · stop on any shelf to look around · sit on the crown · climb back down |
| Meadow Walk | Sit under the pipal · rest at the field shrine · sit on the bench at the far edge · cross the brook on the stepping stones |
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
- Facing the water from that lane, the view steps up over the visitor's head and leans
  half a metre out over the pool instead of turning away to find room (b29), so the
  pool you turned to look at stays in the frame.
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
| `live.js` | The shared courtyard: a visitor's anonymous place and posture in a free Firebase Realtime Database, and the greeting that travels between visitors |
| `remote.js` | The other visitors: their avatars animated from that presence, and the two quiet pilgrims who keep the courtyard company when nobody else is in it |
| `vendor/firebase/` | The Firebase JS SDK (app + database, ES modules), kept local so nothing is fetched from a CDN |
| `three.module.js` | three.js r170 |

## Notes

- The temple is an original design inspired by South Indian courtyard temples; it does
  not reproduce a specific monument or its deities.
- No accounts and no storage: state lives for the session only. The one thing that leaves
the page is the anonymous place and posture of your visitor while the courtyard is open
(see `privacy.html`).
- Tested in headless Chromium at 390×844 (portrait): every station can be reached by
  walking from the start, fires its animation and sound, and the console stays clean.
  Physical iPhone touch, pinch and audio output are not yet verified.
- Build `b35`. Module imports carry `?v=b35` so browsers pick up a new version.

## The far view (b26)

Everything past the terrace was a dark valley and five smooth purple humps. It is now
the sacred landscape the temple was built to face:

- **Four ranges of peaks**, each a single unlit mesh of jagged triangles: plum in front,
  lighter and hazier behind, with snow on the two farthest that only the summits catch.
  The crest of each range takes the sunset on the side the sun is on.
- **Bands of warm haze** stood between the ranges (additive rings), so the ridge behind
  rises out of its own mist.
- **A river with the sunset on it**: one winding strip with a small shader — deep water
  near the eye, the whole of the sky far out, and a lane of broken golden glitter down
  the sun's azimuth that runs and flickers.
- **Lamps on both banks**: clay diyas drawn as points at a real size in metres, plus a
  few floating out on the water, each with its own slow flicker.
- **Gopurams on the far shore**: three stepped temple towers and one further back, each
  with a lit crown and a halo; a low line of town lights glows behind them.
- **The sky**: a five-stop dusk gradient, ~900 stars that breathe, a thin crescent moon
  with a halo, and two veils of dusk cloud.
- **Fireflies** rise and wander over the grounds all evening.

All of it is a handful of draw calls (204 at the roof, nineteen fewer than b25) and no
new lights.

### The camera on the stair and the roof (b26)

Two things used to dive the view into the back of her head up there:

- the roof's waist-high rails and the raking cheeks of the stone stair were walkway
  colliders, so the camera treated them as walls. They are now flagged `cam: false`
  and the camera simply sees over them;
- the shikhara was one full-height fence rectangle. It now blocks the camera as its
  seven tapering tiers, each at its own height, with a tighter standoff.

And the view itself keeps a **1.7 m gap from her head in three dimensions**: as the room
behind runs out it rides up over her instead of dropping onto her. Measured over the whole
roof deck in eight directions at every step, the closest the camera now comes is 2.3 m
(it was 0.66 m beside the tower in b25). In the narrow pool walk the camera still swings
aside as it did in b25.
- Sitting poses: on the floor or a mat she settles cross-legged (knees low, shins
  tucked in), and on every bench, cushion and stone seat the hips rest on the
  seat with the knees out past its front edge. Sitting no longer swings the
  camera round to the back of the seat.

## The stair, the hall doorway and the moon (b27)

Three things a real phone recording of b26 showed:

### Climbing the stair

With the view dragged even a little to one side, the flight tore the camera down to
the back of her head: the covered walk's roof edge sits at shoulder height beside
the 1.2 m slot, so every direction but straight along the flight read as a wall. The
old rules answered that by pulling in to 0.95 m and climbing over her head — and the
climb took the lens over the roof's edge, where the slab then filled the frame. The
same thing happened in the lamp hall, where the climb ended inside a hanging lamp.

What changed:

- **The lens pad ramps in.** A visitor can stand 0.24 m from a pillar (that is the
  walking pad), so a camera that demands its full 0.32 m right at her head reads
  every direction as blocked the moment she comes near one. The pad now starts at
  her own walking clearance and only reaches 0.32 m a third of a metre out.
- **Round stone takes a smaller pad** (0.14 m) than a flat wall, so a column 0.6 m
  off the centre line no longer walls the whole flight in.
- **On the flight the view keeps to the flight.** The stair is the one place in the
  grounds with no room in any direction but along the stairs, so the camera stays
  behind her within about 20° of her heading, at the normal distance. A dragged
  view eases back to that instead of diving into her head.
- **The distance follows the direction the camera has actually reached**, not the
  one it is on its way to — otherwise the lens is aimed metres down a ray whose free
  stretch is half a metre and the clamp snaps it onto her head.
- **The climb over her head is capped by the lowest thing overhead** (a roof slab,
  the covered walk, a hanging lamp), so it can no longer rise into one and film its
  underside while she is hidden below.
- **The drag is smoothed as a turn**, and the camera is placed on the wanted spot
  each frame, so there is no straight line between two spots for a post to trap it
  behind. A swing is also capped at about 12 m/s of lens travel.
- Hanging lamps and the hall bells are solid to the camera and count as ceilings.

Measured with the frame-stepped harness (`tools/b27_stair.py`, `b27_hall.py`,
`b27_lane.py`), climbing and descending the flight in eight view directions at three
zoom levels: the closest the camera comes to her head is 1.9 m (it was 0.5 m in the
recording), the lift stays at zero on the way up, and a frame-to-frame lens step that
used to swing 2–4 m between a far spot and her head is now 0.2–0.9 m. The pool lane
and the hall interior keep their distance too, with the camera never inside stone and
never under the floor.

### The hall doorway

Entering past the two door columns is the same story — a column at her shoulder made
every direction look blocked — and it is fixed by the same three things: the ramp-in
pad, the smaller pad on round stone, and the capped climb (no more lens inside a
brass lamp).

### The moon

b26 hung a 5.4°-wide crescent inside a wide glow; at the top of a portrait screen it
read as a white arch behind the place badge. It is now:

- a clean sliver on a transparent canvas — the glow disc is gone, a thin bloom stays
  inside the moon's own footprint;
- a quarter of the size (9.5 world units at 360 m out, about 1.5°);
- about 20° up and north-east, where the terrace's own view over the railing has
  open sky beside the badge rather than behind it.

From the roof deck the sliver sits below the "Roof Terrace" badge (screenshots:
`shots/b27/moon-deck-*-hud.png`).

## The tower climb and the meadow walk (b28)

Two things were asked for the evening after b27: a way up the seven-tier tower on
the roof, and a way out of the courtyard into the grass and the trees.

### The climb

The tower's south face now carries **seven carved shelves**, one at the lip of each
tier, alternating left and right up the wall, each one a stone slab with a bracket
tapering back into the face. The tier above each shelf is a step, so the whole face
reads as the way up.

- Stand on the roof deck in front of the tower and the gold button offers **Climb
  the tower**. There is no teleport and no stair: she reaches for a shelf, hangs,
  pulls her knees over the lip and stands on it, then reaches for the next —
  hand over hand, the leading hand swapping with every shelf, the chest held close
  to the face, hips first and then the body tipping in over the edge.
- Seven moves and about ten seconds to the crown, with a small stone scuff on
  every grab. **Press the button on any shelf to stop** there and look around;
  press it again to climb on. The place badge counts the tiers as she goes.
- The crown is three carved courses with a low parapet and the kalasha beside it:
  she crests on the south side, steps round the kalasha and stands at the
  north-west corner facing the valley.
- **Arriving is the reward**: the view eases back and up on its own, the aim lifts
  past her shoulder, and the whole grounds lie below — courtyard, hall roof, the
  lotus pool, the east walks, the meadow to the south, the river with the sunset
  running down it, the lamps on both banks and the gopurams on the far shore.
  A bell and a singing bowl mark it, and a caption names the place.
- **Sitting** on the crown (the sit button) keeps the wide view.
- The gold button on the crown is **Climb down**; the descent plays the same route
  backwards, hands first and feet onto the shelf below, back to the deck.

Measured with `tools/b28_verify.py` (every frame of the climb): camera to head
never closer than 5.06 m, never inside stone, the largest camera step between
frames 0.76 m; 10.5 s up and 10.5 s down.

### The meadow walk

The courtyard used to end at a kerb with dark grass beyond it. The world now
reaches 16 m further south (`BOUNDS.minZ` -34) and the ground is dressed:

- **A paved path** of two ribbons leaves the courtyard's south-west and south-east
  corners, runs round a field and comes back — 1.75 m of stone with the courtyard's
  own paving texture. A spur leads off it to the field shrine.
- **A brook** crosses the meadow with a small shader of its own (deep water near
  the eye, the sunset far out, a glitter lane), two courses of flat stones holding
  the banks and **five stepping stones at each of two crossings**. The path stops at
  the water: the brook is fenced to walking, so the way across is the stones.
- **The pipal rest**: an old tree over a round stone floor with a ring rim, seven
  diyas and a seat — *Sit under the pipal*, and the field goes quiet.
- **A field shrine**: a carved pillar with a niche and a brass finial, an offering
  bowl, a low stone bench, and a pause that reads as the evening's rest stop.
- **A bench at the far edge** looking back up at the tower, and eighteen stone
  lamps along the path, each with a warm pool of light on the grass.
- **The field's edge** is a dry-stone wall along the south and both sides, so the
  meadow ends on purpose instead of at an invisible line.
- Fireflies now drift over the meadow as well, and the sun's shadow frustum covers
  the whole ground (so the far bench casts its shadow too).

The meadow lies south of the temple, and the sun stands low in the north: the whole
field is in shade at this hour, so it carries a little afterglow of its own and the
lamps do the rest. Walking the ring, the camera stays outside stone all the way
(`tools/b28_verify.py`, eight legs, 3–7 s each).

## The lotus pool, seen whole (b29)

Walking the 1.3 m lane between the hall's east wall and the pool's rim, the visitor
turned to look at the water and the view jumped onto the back of her head. Two things
were wrong, and both came from the same geometry: the wall is 0.6 m behind her back
while eight metres of water lie in front of it.

- **The view turned away instead of looking.** With no room behind her, the fan of
  directions (b27) found its clearance by swinging up to 1.4 rad aside — and the pool,
  the thing she had turned to see, went out of the frame while the lens slid along the
  wall. Now, when the water is ahead and the room straight behind her aim is short, the
  lens leaves the fan alone, climbs to 2.55 m above her head and leans 0.58 m out over
  the pool, aiming down the water 3.5 m ahead. Her aim is kept, so the pool is what she
  sees. The climb is a blended position, lifted out of any eave it would be started
  under, so no frame is ever inside stone.
- **No way to take the whole tank in.** Portrait is narrow: at 58° the frame is 28.6°
  across, and the pool is 9.1 × 7.3 m. The eye button (fourth in the camera column,
  shown only by the water) draws back to a boom over the pool's west-south-west shore,
  widens the lens to 78° and aims at the far side of the water; a slow drift of ±0.03
  rad keeps it from being a still photograph. Walking, zooming or pressing it again
  hands the view back.

Measured with `tools/b29_check.py` (390×844), the whole rim — sampled every 10° around
the tank at rim height — projects inside the frame at the lookout (max |x| 0.93,
max |y| 0.49 of the half-frame). In the lane, all 360 tested spots and view directions
keep the camera out of stone at least 2.08 m from her head (`tools/b29_sweep.py`), and
`tools/b29_walk.py` walks the lane turning to and from the water: at the worst moment
the camera steps 3.09 m between frames, which is the b28 snap at the hall corner as she
enters the lane, unchanged; the frames with the camera inside stone fall from 43 to 22
in that walk and from 11 to 0 in the southbound one. The b28 checks (stairs, hall,
roof, lane, tower, meadow) come back identical: 100 cases, the same 8 pre-existing
flags, min camera-to-head 0.65 m.

## The ranges step back (b30)

A note on the r/threejs post (`u/plus2link`) put the background in words better than
any of the build notes had: *the ranges read as layers, but each layer is a single
tone at nearly the same value, so the nearest range competes with the temple roof*.
Looking at the terrace view, that is exactly what was happening — five flat curtains
of plum, the nearest almost black (perceived luminance 0.12 at the foot, 0.18 at the
crest), so the heaviest shape in the frame above the temple was not the temple.

Each range is now painted in three bands of its own colour — a **foot** in the
valley's shadow, a **body**, and a **crest** that takes the last light — on a
mid-height ring at 42 % of the range's ownheight, so a low shoulder and a tall summit
each get their own gradient. The five ranges sit on one ladder, nearest first:

| range | radius (m) | foot | body | crest |
| --- | --- | --- | --- | --- |
| 1 (near) | 96 | 0.11 | 0.18 | 0.27 |
| 2 | 130 | 0.14 | 0.22 | 0.32 |
| 3 | 178 | 0.17 | 0.27 | 0.39 |
| 4 | 236 | 0.21 | 0.32 | 0.46 |
| 5 (far) | 306 | 0.26 | 0.39 | 0.54 |

(perceived luminance, 0–1; the sunset behind them runs 0.63–0.70). Two more things do
the depth:

- **Relief.** A flank that climbs toward the sunset takes the light and the flank
  that falls away keeps the shadow, so every summit is lit on one side and dark on
  the other (a curtain of vertical triangles has no normal to light, so it is written
  into the vertex colours). The far ranges lose the relief to the haze, which is what
  distance does to it anyway.
- **A capped warm rim**, so a crown never mixes more than 55 % of the way to the
  sunset colour — uncapped, the far crests washed out to the same value as the sky
  and their silhouettes went with them. A fifth haze band now stands in front of the
  farthest range.

The temple's own roofs are warm and much darker than any range now, so they are the
crispest dark shape in the frame. Cost: **one more draw call** (the new haze band) and
4,280 more triangles (four triangles a segment instead of two, five ranges); the
ranges are still one unlit mesh each, no lights.

Checked at 390×844 (`tools/b30_views.py`, `tools/b30_shots.py`, before/after in
`shots/b30/`): the terrace rail, the tower crown, the temple roof, the meadow and due
east/west all keep the ladder, with the console clean. The b29 pool work is intact —
`tools/b29_check.py` returns the same numbers as b29 (the whole rim inside the frame
at the lookout, max |x| 0.93, |y| 0.49; lane gap 3.17 m, lookout gap 8.68 m) — and
`tools/b28_verify.py` walks every leg of the meadow and climbs the tower to the
summit unchanged.


## The courtyard, shared (b32)

Until b31 the only visitor in the courtyard was you. The empty benches and the unlit
lamps asked for company, and a walk you take alone is a walk you cannot tell anyone
about — so b32 lets several people walk the same courtyard at the same time.

**How it is shared.** Presence lives in the same free Firebase Realtime Database that
`작은 성당` (Little Chapel) already runs on the Spark plan, in a room of its own
(`chapel/rooms/lamp-courtyard/u`). Its rules read the room openly and let each visitor
write only their own node, with a name capped at 24 characters — Lamp Courtyard needed
no rule change, no new project, and nothing to pay. A visitor is given a random name
from the courtyard's own pool (Diya, Asha, Aarav …) when they arrive; the session
identifier, the name and the look last as long as the tab does.

**What travels.** About seven times a second while something is changing (and once
every twenty seconds when it is not): `x`, `y`, `z`, heading, walking, sitting (and
whether on a bench or the floor), the tower climb, and any gesture with the moment it
began, so the far side can play it from its own first breath. The local walker keeps
writing its own node; a write that lands while another is in flight is remembered and
sent the moment that one lands, so a slow link never leaves an old posture behind. A
closed tab is cleared by `onDisconnect()`, and an entry left behind by a crash is
ignored after 75 seconds.

**What is drawn.** Each visitor gets the same chibi rig as the local walker, built
simple: no ear flower, no side locks, no pins, and one marigold band instead of
twenty-two separate flowers — 42 meshes against the local walker's 73. Their walk
cycle, heading, seat and gestures are smoothed from the last update (11/s position,
10/s heading, 9/s posture), and a jump of more than 4.5 m is taken at once rather than
slid through the walls. On a phone six visitors are drawn at most, on a desk eight;
the nearest are kept. Their name tags are the same gold-rimmed capsules the local
walker wears, over their heads.

**The count and the bow.** The lamp at the top of the screen reads `1 here` or
`N together` as soon as the room is reached, and a `🙏 Namaste` button beside it sends
the small bow to everyone in the courtyard — the same bow the small button by the
action button makes, only heard: the far side sees the palms come together and reads
`<name> greets you`.

**Nobody here.** The courtyard has no local crowd to fall back on, and an empty one at
dusk reads as abandoned. Two quiet pilgrims fill it: a visitor meditating on a hall mat,
and one standing at the pool who bows toward the water every so often. They wear a
cooler, dimmer tag that says `Pilgrim`, they hold their places (no walking into walls),
and they step away the moment a real visitor walks in, so a person is never mistaken
for one of them. When the connection is unavailable or the room cannot be reached, the
courtyard is simply a private walk again and the badge never appears (`?live=off` does
the same on purpose).

**Arrivals.** Two people opening the courtyard in the same moment land on the same
paving stone. The far visitor is drawn up to 0.85 m to the side while their place on
the server stays put, so the two stand beside each other and walking away puts them
back exactly where they are (b33, widened in b34).

**Checked** (`tools/b32_live_two.py`, two browser processes, `shots/b32-*.jpg` and
`shots/b32-live-two.json`): both sides see the other's avatar and the `2 together`
count; A walking 5.2 m appears 5.2 m away on B's screen; A sitting on the floor arrives
as a floor sit (`sit 1`, style floor); A's bow arrives as `namaste` with the palms rising
and B's caption reading `A greets you — Namaste`; the reverse greeting arrives too; when
A leaves, B's count falls to `1 here` and both pilgrims return. Six extra avatars cost
about 170 draw calls (2045 against 1875 at one fixed camera), which is why the cap
exists.


## The quiet round, the shared lamps, and the old watchtower (b35)

b35 is the package the four AIs settled on (Gemini, ChatGPT, Instinct and the
courtyard's own notes, 2026-12-09): the things a Hindu visitor would look for in a
temple courtyard, done with what the page already had — no new data, no rule change,
no free text.

**The quiet round.** Walk round the hall keeping the shrine on your right (up either
side walk, across the back, home round the front) and a soft gold ring gathers under
your feet, deepening as you come round and fading the moment you stop or turn back.
Nothing is pressed, nothing is counted, no words are shown and the other way round is
never scolded — it simply stays dark. The turn is measured from her own place round
the hall's centre (`PARI` in `app.js`): the plinth and the compound walk bound the
ring, an angular step larger than 0.35 m is no step at all (a ride, a tab waking up),
and the accumulation is signed, so pacing back and forth gains nothing. The light is
the meditation aura's own ring, scaled and lit from `S.pari.glow`.

**Lamps afloat.** A lamp you set on the pool is written into your presence node
(`l`, `lx`, `lz`, `lt` — fields the room's rules accept without any change) and drawn
on every other visitor's water while you are still here, as the clay pot or the dona,
the little leaf boat a lamp is set on at the river. The top of the screen counts them
(`1 lamp afloat`, `N lamps afloat`) for as long as their visitors are connected; a
closed tab takes its lamp with it.

**Two bows.** The courtyard already sent a bow; now two visitors who bow to each other
inside five seconds see `You and <name> exchanged Namaste 🙏` and a handful of petals
over their heads. The five-second window and a six-second cooldown live in `live.js`
(`checkExchanges`), so a pair cannot rattle the message back and forth. The bow button
keeps its own five-second cooldown.

**Names are numbers now.** The name travels as an index into the courtyard's pool (`i`)
and `n` goes out empty: the room's rule still wants a string of at most 24 characters,
so it gets one. The far side draws a name only when the index is one of the pool's (or,
for a tab still open on a build before b35, when the name itself is exactly one of the
pool's); anything else is drawn as `Visitor`. A modified client can put whatever it
likes in `n` and nobody will ever see it — there is no free text in this app, and none
is drawn (App Store 1.2).

**A quieter wire.** Four writes a second at most while someone else is here, one every
20 s when nothing is changing, and one every two to four seconds while you are alone
(the visitor's own id picks the gap). Positions are quantised to a centimetre before
the comparison. Measured on a lone tab (`tools/b35_traffic.py`): four writes in twelve
seconds, gaps 3.7–4.1 s, with `aloneGap` 3519 ms.

**Others.** A button beside the count hides every other visitor (their lamps stay on
the water); the choice is remembered in `localStorage`. It is there for anyone who
would rather walk the courtyard alone without turning the world off.

**The conch, the threads and the watchtower.** `audio.js` gained a shankha — a breath
that swells into a warm horn, the sound an aarti opens with — heard once when you first
step into the lamp hall. The wish ribbons under the banyan are now pairs of red and
yellow threads (kalava), thin strips instead of wide cloth. And the temple spire that
stood on the roof is an old watchtower now: the steep shikhara taper is gentler, the
carved corner spires and the gold kalasha are gone, each storey carries a timber course
and a corner post, the deck is a step proud of the top storey with timber rail posts,
and a brass lantern burns where the kalasha stood. The seven ledges, the climb and the
view from the top are untouched; only the name (`Sunset Tower`, `Climb the watchtower`)
and the silhouette changed, so nobody is asked to scramble up a sacred spire.

**Aerial perspective.** Following `u/plus2link`'s note (and the user's approval of 12-07),
each range now also loses a little of its own colour to the dusk haze in front of it and
comes down in saturation with distance — the fifth range belongs to the sky instead of
standing in front of it. The b30 ladder of value and warmth is unchanged.

**The pool lane.** The basket of clay lamps stood where the west lane between the hall
and the lotus pool narrows to 0.26 m — b25 had moved it into the walk trying to get it
out of the walk. It now stands clear of the lane, in the open corner between the hall's
east wall and the pool's north shore, so the way round to the hill terrace is walkable
again.

**Checked** (`tools/b35_pari6.py`, `tools/b35_live_two.py`, `tools/b35_exchange.py`,
`tools/b35_traffic.py`, `shots/b35-*.jpg|png|json`): a lap of the hall tapped out
waypoint by waypoint gathers 6.27 rad with the ring lit and no caption, and the same lap
walked the other way stays at 0.00 with the stone dark; two visitors exchange a namaste
and both read `You and <name> exchanged Namaste 🙏`; a lamp floated by one is counted as
`1 lamp afloat` on the other and drawn on their water (`l 1, lx 9.3, lz 3.2` on the
wire); a hand-written node (`n: "HACKED NAME TEXT", i: 999`) is drawn as `Visitor` by
both; a lone tab writes four times in twelve seconds; `Others` takes the visible visitor
count from 1 to 0 and back.

## The sound of the place, and eight things that were wrong (b36)

b36 is the list the user left on 2026-12-10 after a week on the real device — seven
small wrongnesses and one piece of work he had been asking for since the sound meeting.
All eight are in.

**The bench on the hill terrace.** `Pause at the terrace` stood at `(0, 18.2)`, dead in
front of the terrace bench, so the nearest thing at the bench was the pause and the seat
was never offered (`NEXT-TODO` 1, the note from the phone). The pause has moved to the
rail a little west `(-3.4, 19.3)` and the bench keeps its own front step at `(0, 18.2)`;
standing there now labels the button `Sit on the terrace bench` and the sit animation
takes her up onto it (checked: `seatY 1.86`, then `Stand up`).

**The guide closes.** On a phone the `?` guide was taller than the space between the top
bar and the dial, so it ran up over the very button that opened it. It now has a
`max-height` of the screen minus the top bar, the dial and both safe areas, scrolls
inside (`overflow-y: auto`, `touch-action: pan-y`), and closes three ways: its own `×`
in a sticky header, a tap on the dimmed courtyard (`#help-scrim`), or Escape. `?` again
works too, because the scrim under it now takes the tap and closes.

**The sound comes back.** iOS turns the audio context `interrupted` (not `suspended`)
when the app goes away, and a WKWebView can even come back saying `running` with a clock
that no longer moves. `unlock()` now resumes whenever `ctx.state !== 'running'`, and one
recovery function is bound to `visibilitychange` (visible), `pageshow`, `focus` and the
first `pointerdown`/`touchend` anywhere. If the clock has not advanced 0.9 s after a
resume, the graph is rebuilt from scratch (old context closed, new one built, place and
mute restored). Checked in the browser: a suspended context is `running` again after a
`visibilitychange`.

**The walls hold.** The west covered walk's low parapet is drawn at `x = −(8.5 + 2.05)`,
but its collider was written `rect(sx * (COL_X + 1.9), sx * (COL_X + 2.2), …)` — on the
west side `sx = −1` turns that into `minX = −10.4, maxX = −10.7`, an inverted rect that
blocks nothing. That was the wall the user walked through in the flower garden
(`Sit in the side walk` on the far side). The call site now passes its two x values and
`rect()` itself normalises `min`/`max` for x and z, so no other mirrored collider can go
quiet the same way. Every point of the parapet's drawn footprint is now blocked
(`tools/b36_verify.py`), and a body walking west stops at `x = −10.10` (the wall's face
less the 0.24 m body pad).

**The walls have pictures.** The hall's outer side walls carried the same carved
figure in every niche — a cylinder, a ball and a bar, which read as a row of chess
pawns. Each of the eight niches a side now carries its own relief, drawn once into a
256² canvas and used as both the colour and the bump map of its panel (no extra draw
calls): a lotus medallion, a standing diya, a mandala, a seated figure with a halo and
joined palms, and a kalash of leaves, cycling so no two neighbours match and the two
walls differ. A carved sill, a gold boss and a small kudu arch (three instanced meshes
for all sixteen niches) crown each one.

**The back wall speaks to the terrace.** From the hill terrace bench the hall's rear
wall was a wide, blank sheet of plaster. It now has a carved plinth and a cornice with
dentils, corner pilasters, three niches with their own reliefs (lotus, a seated figure,
a diya), a small brass lamp on a shelf under each with its glow, and a vine that has
found the west corner. The whole thing is about twenty draw calls, most of them
instanced, and the wall now reads as the back of a temple rather than a wall.

**Names you can read.** The badge over the visitor's head was 0.60 m wide with a 52 %
background, so `Me · Tara` was a smudge against the dusk. It is 0.72 m wide with a 90 %
background, a brighter rim, bolder 44 px text with a shadow, `toneMapped: false`, and it
no longer fades to a quarter when the camera comes close (0.4 is the floor).

**The sound of the place.** Following the four-AI sound meeting of 2026-12-10 (the user
liked both samples and chose the hybrid), the courtyard is spatial and only the bell
brings music:

- **Beds by place.** A tanpura-ish bed at A2/D3 with its octaves at 220–440 Hz (the
  part a phone speaker can carry), a low pad, a moving wind, a high leaf-air, the
  lotus pool's water and the roof's wind. `setPlace()` crossfades six layer gains on
  every zone change: the hall muffles the outside (wind 0.055), the pool brings water
  up (0.115), the roof terrace and the watchtower raise the wind and hush the court.
  The pool also has its own hysteresis by distance, so stopping at the rim is rewarded:
  water up at 1.35 pool-radii, down at 1.9 (checked `0.111 → 0.115 → 0.004`).
- **Footsteps by ground.** Stone rings with a pebble tick, the tower's timber ledges
  knock hollow (a 132 Hz thock under a band-passed scuff), the garden's moss and the
  meadow's earth swallow the top of the step.
- **The bell, and what comes with it.** The bell's bus is 0.45 (was 0.9, −6 dB). Ringing
  it ducks the beds to 0.42 and brings a short phrase in the reel's own voice
  (`work/lamp-reels/make_audio.py`): tanpura plucks Pa–sa–sa–Sa under a bansuri line in
  D major pentatonic (D4→E4→F♯4→A4, glissando, vibrato, breath). It is synthesised in
  the page, 0 KB, and never repeats closer than 6 s. The conch does the same, quieter.
- **The crickets are gone.** The two square-wave chirp trains were 8-bit game texture,
  not evening air; they are removed rather than made louder.
- **Rites duck.** Lighting, offering, floating a lamp, incense and a ribbon each step
  the beds back for a moment (`duck()`).
- **Reverb is cached.** The convolution impulse is built once per
  (seconds, decay, sample rate) and kept in a `Map`; event sounds no longer rebuild a
  2ch × 3.2 s buffer every time. Noise buffers are cached the same way.
- **Measured** (`tools/b36_levels.py`, analyser on the master): courtyard ambience
  RMS −32.8 dBFS (peak −22.6), hall −33.9, pool −36.0, and the bell moment peaks at
  −13.7. Draw cost of all the new carving: 1,118 → 1,126 calls and 138.9k → 145.6k
  triangles (b35 → b36, same camera), so nothing here costs a frame.

## The middle of the courtyard was a trap (b37)

The user's recording from the phone (2026-12-11 16:18, TestFlight `1.0 (7)`) shows her
standing on the rangoli, the stick pushed to the side, and the whole courtyard swinging
round her: nine seconds of walking and not one step out of the medallion.

The cause was the walk camera, not the ground. `moveBy()` eased `camYaw` in behind her
yaw whenever she had been walking for a moment and the player had not dragged for 1.4 s
(`S.camYaw += diff * dt * 1.1`). The stick moves her *relative to the camera*, so each
degree the camera turned also turned the meaning of the stick: push it sideways and she
sets off at ninety degrees, the camera swings in behind her, the same sideways push now
points somewhere new, and she curves. Held for 1.6 s from the middle of the rangoli, the
eight directions used to cover 1.38 m to 3.57 m — a spread of 2.19 m in the same time —
and 4 s of three o'clock swung the view 5.59 rad and brought her back to where she
started (`tools/b37_cam.py`).

The follow is gone. The view now turns only where the visitor turns it — a drag on the
scene, a pinch, or the compass button (which still puts it back behind her back) — and a
walk in any direction is a straight line in the world it started in. Measured again from
the same spot: all eight directions 3.57 m, spread 0.00 (`tools/b37_stick8.py`), and the
worst sideways walk now crosses the forecourt to the lantern post at `x = −6.63` instead
of circling (`shots/b37/`). Nothing else about the camera is touched: the shoulder step,
the wall swing, the pool look-over and the flight slot all run as in b36.

The ground round the medallion was never at fault — `world.blocked()` is clear at body
radius on every ring out to 4 m in eight spokes, and the first stone it meets is the
lantern post at 4.5 m.

## A quiet round (b38)

The sauna-goyo reference the user liked is not a feature but a promise: say at the door
what this is and how long it takes, keep the order in the map, and when it ends give
nothing but the room back. Five AIs argued about it on 2026-12-12
(`work/sauna-goyo-5자회의.md`); the courtyard takes the version that fits it:

- **`A quiet round · 2–3 min`** — `1 Light a lamp → 2 Sit and listen → 3 Stroll the
  courtyard`, in any order, none of it required. The numbers and the “what you can do
  here” lines are printed **only** in the start card and in the `?` guide; the HUD line
  carries the step's name and a way out, never a number, a score, a percentage or a badge.
- **One line under the place name** (`#round`): the step, a single sentence, and
  `End round`. Lighting any lamp (the shrine, a brass stand, the terrace, or a clay lamp
  set on the pool) carries the round to the sitting; a seat alone does too — nothing has
  to be found first, and the gold button still walks her there.
- **Sitting is the listening.** When the sit has landed, the line changes to
  `Three slow breaths — in … and out. Your footsteps have stopped.` After twenty seconds
  of it, `Stay as long as you like`; standing up then moves the round to the stroll.
  Rising early counts nothing against anyone — the sit simply waits again. The whole
  thing is words and one still flame, so a muted phone, reduced motion and a screen
  reader all follow the same path; nothing animates.
- **The end is one line.** Twenty seconds of strolling (or three minutes in the step)
  leaves `Now wander freely.` and the HUD line goes. No completion badge, no percentage.
- **Two values kept**: `{step, at}` in `localStorage` (`lamp-courtyard-quiet-round`).
  Inside half an hour a round is taken up quietly where it stood; a stored round older
  than that is dropped without a word, and a round left running in the tab lets go of
  itself at thirty minutes. `End round` clears it at once.
- **No modal on the lamp.** The old first-lamp hint opened a `Sit with the lamps` dialog
  nine hundred milliseconds after the shrine lamp — the exact “one dialog after another”
  the meeting ruled out, and it landed right on the new sitting step. It is now a caption,
  and during a round it is not shown at all because the HUD line already asks for the sit.

Checked in Chromium at 390×844 (and 375×667, 360×640, 430×932, 1440×900): the start card,
the guide's `1·2·3`, `Light a lamp`, `Sit and listen` seated, `Stroll the courtyard` and
`Now wander freely` are photographed in `shots/b38/`, and no HUD box overlaps or clips —
the top mark, the tools, the place pill, the live row, the round line, the caption and the
controls are measured pairwise (`tools/b38_round.py`). The real buttons are walked too
(`tools/b38_flow.py`): `End round`, the small sit button alone carrying the round from
one step to two, and the gold button lighting `lampGateW` and moving on. b36–b37 stay
green: `tools/b37_cam.py` (every direction 3.10 m from 1.4 s, camYaw 0.00 swing),
`tools/b36_help_audio.py` (guide closes by ×, scrim and Escape; audio comes back after
`suspend`), `tools/b36_verify.py` (parapet segments all blocked).
