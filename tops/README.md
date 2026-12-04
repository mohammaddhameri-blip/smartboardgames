# TOPS

A classroom spinning-top game supporting 2–30 players with a paired phone controller.
It is independent of the other Smartboard Games and uses a browser-based fixed-step
physics simulation on the smartboard. Each top's silhouette, size and weight distribution now affect the battle. The
simulation is a simplified top-down model of spinning bodies: wider or heavier
designs resist acceleration, pointed designs transfer their rotational energy
into stronger knockback and lose spin in the process, while rounded designs
retain spin and exert wear during contact. Off-centre mass produces precession
and wobble. Collision, drag and abrasion dissipate energy. Directional powered
Zoom Cards add energy to tops crossing their centre and redirect them along
the floor arrow; each top has a short re-entry cooldown. Four tiles are built
into every arena.

## Play
1. Open the [smartboard arena](https://mohammaddhameri-blip.github.io/smartboardgames/tops/).
   Tap **Full screen** once on the smartboard to keep browser chrome hidden.
2. On the phone, open [TOPS Host](https://mohammaddhameri-blip.github.io/smartboardgames/tops/host.html)
   and enter the displayed room code, or scan the QR code.
3. Type a pupil's given name, or use **Names** to paste a class list (one name
   per line). The list advances automatically after each registration.
4. Optional: tap **Draw your top** to draw on the canvas, take a photo of a paper
   sketch or upload a drawing. Draw a closed outline from above to define the physical shape. Use the pen colours, eraser,
   undo, rotation and flip. **Photo** and **Upload** open the same crop editor on
   the smartboard and phone. Drag a crop or its corners, rotate or fine-rotate,
   optionally choose Original/Contrast/B&W/Vivid, and adjust background removal
   from 0% (off) to 100% (strong). Use Show before to compare; the original is
   retained until the sketch studio closes, so the adjustment is reversible
   while editing. Transparent uploads start at 0%. Select **Use cropped photo**
   to apply, then **Use this top** to register the normalized sketch.
   The original photo stays on the editing device; only the compact sketch
   and its silhouette are sent to the paired device.
5. Tap a colour, tap a starting point, then tap a direction. The third tap
   registers the named top immediately. The phone confirms registration.
   Use Edit next to any pupil to change their drawing or launch settings. The
   standard top remains available with no drawing required. Choose Small, Medium
   or Large before selecting a spawn point; Medium is the default.
6. Select an arena and start the battle. All tops launch after three seconds.
   Pause, resume, restart or end from the paired phone.
7. The last spinning top wins; simultaneous eliminations may tie. Battle Again
   retains the same pupils and launch selections. Back to Setup lets them edit
   their colour, spawn and direction.

Remote commands use the existing Supabase Realtime project and a random eight-character
room. Both devices must have internet access. Do not share room codes publicly; use
pupils' given names or nicknames. The roster is held in the board's browser session,
and normal broadcasts are transient (no new database table or pupil account).
The local registration button on the board provides a fallback if pairing is unavailable.

Browser security requires a gesture on the smartboard itself for native fullscreen.
A remote start automatically hides the board's game menus and fills the viewport;
tap Full screen at setup or install the fullscreen PWA to remove browser chrome as well.

## Verification
```sh
node tops/tests/physics.test.cjs
node tops/tests/photo.test.cjs
node --check tops/photo.js
node --check tops/app.js
node --check tops/drawing.js
```


