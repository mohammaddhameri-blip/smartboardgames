# Sketch Battle — Multibot Bowl v0.7

Sketch Battle is an automatic multibot battlebot game in the `smartboardgames` collection. Pupils draw or scan their chassis, move four standardized wheels, mount zero, one or two independently sized drill/hammer/slasher weapons, and launch their robots into a concave bowl arena.

## Drawing studio v0.7

- **Draw** opens a dedicated full-screen white top-view canvas with the Sketch Rally-style palette, pen, eraser, brush size, square, circle, polygon (3–8 sides), undo, redo and clear.
- Double-tap (or double-click) any solid shape or weapon to show corner handles and a round rotation handle. Drag inside the selection to move it; drag a corner to change width and height independently. Shapes can be duplicated, deleted, or moved forward/backward in the layer stack.
- Weapon 1 and Weapon 2 are independent dropdowns with None, Drill, Hammer and Slasher. A weapon appears automatically at the front/rear and can be moved. Both slots may use the same type. Collision-only bots with no weapons are supported.
- Each weapon's dimensions can be scaled independently from 50% to 200%, with its mount fixed during resize. Larger weapons have greater potential damage and mass as well as size-specific contact reach. Weapon mass and its position affect acceleration, maximum speed and turning in the existing approximate 2.5D engine.
- Move the four wheels on the same canvas; Auto-place suggests mounts. Done keeps the editable artwork as the draft; Save bot registers it after mounting validation. Cancel discards the studio edits. Saved artwork and slot assignments survive reload and roster export.
- Existing photo/phone scans remain editable, including the original outline and precision controls. Connected digital silhouettes retain concave corners; disconnected marks have an approximate single-body collision envelope.

## What is implemented

### Workshop and garage (retained from v0.1)
- Freehand and point-by-point body drawing, editable vertices, photo import with rough outline tracing.
- Four movable standardized wheels, independent weapon placement, orientation and 50–200% sizing, basic mounting checks.
- Local browser battlebot library, JSON import/export, design PNG export.

### Turbo Bowl v0.2 (retained)
- Faster, momentum-driven automatic combat inside a simulated bowl with inward acceleration and wall rebounds.
- **Independent pre-match launch controls** for Robot A and Robot B: directions from 0–355° and powers from 0–100%. Two fixed opposing gates. Initial arrows show directions/power.
- **Three-second countdown and simultaneous launch**. Launch direction influences the initial trajectory before AI steering takes over.
- Faster fixed-step physics (up to 180 Hz substeps) to reduce missed high-speed collisions.
- Impact-energy-based damage from bot collisions, rock impacts and high-speed wall hits; weapon hits remain smaller bonuses.
- **Arena choices**: Classic (no obstacles), Rocks, Ramps, Mixed, or Custom.
- **Interactive custom arena editor**: add rocks and ramps, select and drag them, rotate a selected ramp, remove or clear obstacles, copy the last preset, and persist your custom layout on this browser.
- Rocks rebound robots and may damage parts. Ramps accelerate robots in the indicated downhill direction and can briefly lift them with simplified landing damage.
- Separate wheels, individual weapon and chassis health; visual dents and falling debris for disabled components.

### Weapon animation update v0.3
- Replaced the two large launch-setting arrow cards with compact, collapsible direction/power controls. Initial launch arrows remain drawn on the bowl.
- Drill barrel bands visibly rotate; close sustained contact produces sparks and incremental damage.
- Slasher teeth rotate continuously during combat; close oriented passes add strike damage and sparks with a brief cooldown.
- Hammer swings through a visible wind-up, fast strike and recovery cycle. The blow can miss if the opponent escapes during wind-up.
- Component weapon health affects animation speed/availability; disabled weapons stop rendering.
- Weapon damage occurs during the corresponding animation/contact window instead of granting arbitrary bonuses on every body collision.
- Rigid-body impacts remain the primary source of damage. Weapon timing and contact are approximate.

## Multibot Bowl v0.5 — simultaneous combat (NEW)

The **Test Arena** now supports **2 to 30 battlebots actually fighting at the same time**. This is separate from the previous **30-entrant single-elimination tournament**, which still schedules one 1v1 duel at a time.

1. Register and save pupil drawings to **My Battlebots**, using the phone host or the Workshop.
2. Open **Test Arena**. Select the first two bots in the existing dropdowns.
3. Use **＋ Add Bot** to add additional bots and choose each from the saved garage. Each added bot has optional launch angle (default: inward toward the bowl) and power controls.
4. Or choose **Add All** to load every remaining registered bot, up to a total of 30. No duplicate robot IDs can enter the same battle.
5. Start **Launch selected battlebots**. All selected bots launch together following the 3-second countdown and compete automatically until one operational bot remains or the match clock expires.
6. Robots shrink progressively as more participate, with matching hitboxes, wheel and weapon locations, and collision distances. At 30 bots, their rendered size is about 30% of the original 1v1 size.
7. Auto-steering targets the nearest operational opponent; damage can eliminate individual bots (chassis destroyed or fewer than two functioning wheels). Defeated bots leave the fight, and the winner is the final surviving bot. At the time limit, remaining bots are ranked by their combined health and combat score; an exact tie is reported as a draw.
8. In **Class tournament**, scheduled matches continue to force exactly two bots; the free-for-all list is cleared when a scheduled 1v1 duel begins.

For larger groups the physics integration uses 90–120 fixed steps/second rather than 180 steps/second in 1v1, helping Android smartboards maintain frame rate. Collisions remain approximate circular hitboxes, not precise 3D polygon-to-polygon impacts.

**Automated tests:** Simulations validate 2, 3, 10 and 30 concurrent robots, launch spacing and scaling for every count from 2 to 30, nearest-opponent targeting, elimination and winner selection. Live frame-rate performance and 30-pupil camera workflows still need testing on the school smartboard.

## Classroom Edition v0.4

**Scan inbox.** A phone scan goes into a 30-image pending inbox, so pupils can submit drawings before the teacher equips and saves each bot. The teacher selects a scan to load, edits it, and saves the bot before that scan is removed from the inbox. An unfinished scan can be reopened after refreshing the smartboard.

**Phone host.** Open phone.html on a teacher's Android phone, connect using the 8-character code shown on the smartboard, photograph or upload the pupil's chassis drawing, crop/rotate the photo, and send it to the smartboard. The mobile host is an installable web app (PWA), **not a native APK**.

**More freedom in drawing.** trace.js uses a contour-first detector to preserve many irregular and inward-pointing chassis edges. If tracing is unclear, the legacy convex hull fallback or manual point editing remains available. The smartboard workshop is where the teacher confirms and corrects the bot geometry.

**Precise equipment.** Select any of the four standardized wheels or either equipped weapon and set X/Y coordinates or nudge by 1, 5 or 10 editor pixels. The drawing studio now exposes separate Weapon 1/2 dropdowns, direct corner resizing and rotation (see v0.7 above). Larger weapons reach farther according to their dimensions; damage and mass scale with weapon size. Each weapon can attack, take damage and detach independently. Imported and locally saved single-weapon bots migrate automatically at their existing size (100%). Auto-place proposes wheel and weapon positions; all mounts must pass the existing validation before saving.

**30-pupil competition.** The garage can hold more saved designs, but each single-elimination classroom competition accepts 2–30 participants. Battles remain 1v1, with two robots fighting at once. Knockout matches, evenly spread first-round byes, winner progression, rematches for draws, bracket persistence and CSV results are included. This is **not** a 30-robot simultaneous free-for-all.

**Storage and connection.** Bot geometry and tournament data persist locally in the smartboard browser. Photos are backed up in IndexedDB when available to avoid filling localStorage with 30 camera scans. Pairing uses a session-scoped room code and Supabase Realtime; internet is required on both devices. JPEG transmissions are compressed to remain below the 256 KB Realtime free-tier message limit. Photos are transmitted through the pairing service and are not stored in an online gallery by this app. Use only pupil sketches that the school permits you to photograph. Export backups before clearing browser data.

### How to try the classroom flow

1. Open index.html on the smartboard. In Workshop, connect the phone host and note the pairing code.
2. Open phone.html on Android and enter the same code. Optional: use Chrome's Add to Home screen / Install app to install the PWA.
3. Enter a pupil's name, capture one chassis sketch, crop it, and send it into the smartboard's scan inbox. Repeat for up to 30 pending scans if desired.
4. On the smartboard, select a scan from the inbox, then review/edit the outline, choose one or two weapons, fine-tune four wheels and each weapon mount, and Save battlebot.
5. Repeat for the class, open Test Arena, select up to 30 pupils, and create the class tournament.
6. Launch each duel, let the physics resolve the winner, and continue to the next match. A draw requires replay.
7. Export roster JSON and tournament CSV results for backup.

## How to test
1. Open the Workshop tab. Save at least two unique battlebots, or use the two provided example robots.
2. Open **Test Arena**. Choose Robot A and Robot B.
3. Select Classic, Rock, Ramp, Mixed or Custom.
4. Set each robot's **direction and launch power**. A direction of 0° means right, 90° down, 180° left, and 270° up. Arrows show each selection.
5. Choose **Launch both battlebots** and observe the countdown and automatic fight.
6. To design your own arena, select **Custom**, add obstacles, then tap/drag them on the bowl. Select a ramp to rotate it. Save the custom layout.
7. Equip the example bots with different weapons in the Workshop, then watch each drill spin, hammer swing and slasher rotate in the Test Arena.

## Important limitations
- This is a **prototype with approximate 2.5D physics**, not a validated 3D rigid-body simulation. The visible bowl slope is represented by an inward acceleration. Ramps use directional acceleration and short simulated hops, not full geometric height and ballistic flight.
- Robot and rock collisions approximate shapes as circles. High-frequency stepping reduces, but does not eliminate, all tunneling and collision edge cases.
- Full rigid-body deformation, accurate 3D overturning, shape-specific wheel traction, physical weapon pivot constraints and fully independent detachable rigid parts remain future work.
- Photo tracing now uses a contour-first heuristic, falling back to the earlier convex hull; noisy or difficult sketches still need teacher correction.
- Battlebot geometry, arena and tournament data are local to the smartboard browser. Scanned reference photos use IndexedDB when available. The phone host is an installable PWA, not a native APK.
- The v0.4 integration has been syntax-checked, but mobile pairing, tracing fidelity and full tournament flow still need testing on the actual phone and school smartboard.

## Run
Host index.html via HTTPS (for example GitHub Pages). Workshop and battles can run locally, but phone pairing requires the Supabase JavaScript library and an internet connection.
