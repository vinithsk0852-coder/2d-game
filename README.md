# Circuit Shuffle

Circuit Shuffle is a single-screen circuit-routing puzzle built with vanilla HTML, CSS, and Canvas 2D. Connect the power source to every exit by rotating wire tiles. The campaign has 15 levels, with multiple exits, relays and gates, colored signals, crossover bridges, timed hazards, and an optional surge timer.

## Run

Open `index.html` in a modern browser. There are no build steps, package installs, external assets, or server requirements.

## Controls

- **Click / tap:** rotate a tile clockwise.
- **Right-click:** rotate counter-clockwise.
- **Shift-click** or **L:** lock or unlock a movable tile.
- **Ctrl/Command+Z:** undo the last move.
- **Escape:** pause or resume.
- **Arrow keys on the start screen:** choose an unlocked level.
- **M:** mute or enable synthesized sound.
- Use the **Undo**, **Reset**, and **Hint** canvas buttons during a level.

Progress, best moves, star ratings, hint usage, and the sound preference are saved in browser `localStorage`.

## Implementation

The game runs entirely in `script.js`. Its board model uses North/East/South/West bitmasks; a breadth-first solver checks matching ports and propagates color-separated power. Each campaign layout is scrambled from a generated connected route, and the animation, input, rendering, particles, and audio are updated without external libraries.

The 30 development commits correspond to the requested phases: canvas scaffold; tile model; board layout; solvable generation; power propagation; win detection; pointer mapping; hover detection; rotation controls; interpolation; tile locks; undo; reset; input guardrails; vector rendering; powered traces; hover feedback; particles; synthesized audio; HUD; surge timer; game states; relays; signal polarity; bridge tiles; hazards; campaign; save data; hints; and responsive/high-DPI polish.
