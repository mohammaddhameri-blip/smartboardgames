# TOPS

A classroom spinning-top game supporting 2–30 players with a paired phone controller.
It is independent of the other Smartboard Games and uses a browser-based fixed-step
physics simulation on the smartboard. All tops have the same mass, launch speed and
initial spin; their starting positions and launch angles provide the strategy.

## Play
1. Open the [smartboard arena](https://mohammaddhameri-blip.github.io/smartboardgames/tops/).
   Tap **Full screen** once on the smartboard to keep browser chrome hidden.
2. On the phone, open [TOPS Host](https://mohammaddhameri-blip.github.io/smartboardgames/tops/host.html)
   and enter the displayed room code, or scan the QR code.
3. Type a pupil's given name, or use **Names** to paste a class list (one name
   per line). The list advances automatically after each registration.
4. Tap a colour, tap a starting point, then tap a direction. The third tap
   registers the named top immediately. The phone confirms registration.
5. Select an arena and start the battle. All tops launch after three seconds.
   Pause, resume, restart or end from the paired phone.
6. The last spinning top wins; simultaneous eliminations may tie. Battle Again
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
node --check tops/app.js
```
