# B.A.R.T – Mobile Autonomous Robot

A rebuild of the diploma thesis "Animation eines Beweglichen Autonomen RoboTers B.A.R.T mittels der
Graphikbibliothek Open Inventor" (Animation of a mobile autonomous robot B.A.R.T using the Open
Inventor graphics library, Halle, 7 March 2000) by Bart4223.

Original: https://github.com/bart4223/B.A.R.T

![B.A.R.T in a labyrinth, steered from the terminal window](images/title.png)

## What it is about
B.A.R.T is a mobile robot with a five-joint arm. It is meant to pick up a marked object in an unknown
environment and put it down at a chosen place. The original was written in C++ with Open Inventor and
ran on a Silicon Graphics O2 and on Windows 95.

## Quick start
Needs Node 22.
```
npm install
npm run build   # creates dist/BART.html
```
Open `dist/BART.html` in a browser. Drive with the arrow keys, press T to take the ball, choose a figure
under "Example" to watch a search, or open "Terminal" for the menus of the original.

## Controls (same keys as the original)
| Key | Action |
|---|---|
| R | move the robot (selected at start) |
| ↑ ↓ | forward and backward |
| ← → | turn (the rotation foot extends first, short stop at 0°, 90°, 180° and 270°) |
| J, then 1–5 | select a joint |
| ← → | move the selected joint (short stop at 0°, 90°, 180° and 270°) |
| M | manual mode, nothing selected |
| T | take the ball |
| P | put the ball down, 75 units in front of the robot |
| X | arm back to its home position |
| C | avoid collisions on or off |
| R, then 1–5 | start a search: cave explorer, cave explorer+, Pledge, Bug, Corner |
| Space, Esc | stop the search |
| V | camera: overview or robot view |
| L | open the console with "load " |

With "Latch arrows" one press on an arrow (key or button) keeps B.A.R.T driving or turning; the same
arrow, Space or Escape stops it, another arrow changes over. It also stops in front of a wall, for the
arm and when the window loses the focus. Joints still move only while an arrow is held.

"Drive speed" sets how fast B.A.R.T drives, turns, moves its rotation foot and searches. "Joint speed"
sets how fast the joints move, by hand, while gripping and on the way home. Both offer 0.5×, 1×, 2× and
4× and are remembered. The pause at a right angle stays the same.

"Reset view" puts the camera back to the overview after turning or zooming; B.A.R.T stays where it is,
"Reset" starts again.

All functions are also available as buttons in the toolbar at the top; position, heading, foot, arm and
ball are shown in a panel at the bottom right. The "Modern look" checkbox switches the window and the
3D scene (materials, shadows, neutral floor) and is remembered. Both looks follow the system's light or
dark setting; `Application.Dark On|Off|Auto` in the console overrides it and is remembered.

Installed as a desktop app, B.A.R.T draws its own Dock icon, a stylized B.A.R.T. In the overview, drag to rotate and scroll to zoom.

## The ball
The red flag marks the ball. Drag flag or ball over the floor. The arm reaches it between 21 and 81
units from the middle of the robot, but not under the chassis and the wheels. A refused grip shows
this ring on the floor. "Tool" in the status line is the forward kinematics of the arm, the grip uses
the inverse kinematics.

With "Avoid collisions" the arm is planned so that it does not touch the chassis, the wheels, the
floor or the ball: on the way to the ball, back again and with X. If the direct way is blocked, it
takes a detour over a higher pose. Spots right next to the wheels cannot be gripped without
touching them: then the grip is refused, turn or drive a little. Manual joint moves are not checked.

## The labyrinths
Choose one of the 22 labyrinths of the original under "Labyrinth" ("none" is the free floor). They are
read from the original IV files: walls, rotated walls, columns and cones with their textures. B.A.R.T
starts as near to the middle as it fits, with the ball beside it; "Reset" starts the labyrinth again.

For driving, B.A.R.T is a circle with radius 75, as in the original: it stops in front of a wall.
Turning on the spot is always possible. The ball cannot be dragged or put down into a wall. "Avoid
collisions" also keeps the arm away from the walls; without it, and with manual joint moves, the arm
can reach through them.

## The searches
Choose one under "Search" and press "Start" (or 1–5 while the robot is selected). The red mark on the
floor is the target, drag it where you want it. For the three searches for a way out put it outside of
the exit. The search ends when B.A.R.T reaches the target, otherwise stop it. The way is drawn on the floor.

| Search | Idea |
|---|---|
| Cave explorer | straight ahead, at a wall turn right and follow it for good |
| Cave explorer+ | leaves the wall when it faces the start direction again (angle modulo 360°) |
| Pledge | leaves the wall only when the angle counter is back at zero |
| Bug | goes around the whole obstacle, returns to the point nearest to the target and goes on |
| Corner | follows the wall and leaves it at the first corner from which it can head to the target |

Bug and Corner choose at random whether to turn right or left at an obstacle, as in the original.
"Example" sets up a figure of chapter 7 (7.6 to 7.11, 7.15 and 7.17) and starts it. Start and target
are read off the schematic figures, and two of the examples end in an endless loop on purpose.

The walls are followed along their outlines, grown by the radius of the robot. Walls whose grown
outlines overlap form one obstacle.

## Terminal, console and editor
"Terminal" opens the terminal window of the original ("2×" on its corner doubles its size and back,
if the window has room), drawn from its own IV files: the menus Manual,
Auto and Load slide in, a pressed key sinks and turns green, the news screen shows what happens. In
Load type the number of a labyrinth and press Enter ("+" for laby+1 to laby+12).

"Console" shows the messages of B.A.R.T and takes commands. While you type, the rest of the command
is suggested in grey, Tab or → takes it; arrow up and down repeat earlier commands. The commands:
`load <name>`, `list`, `robot`, `joint <1-5>`, `search <name>`, `stop`, `target <x> <y>`, `take`,
`put`, `home`, `speed drive|joint <value>`, `view`, `status`, `reset`, `clear`, `help`, `Application.Dark On|Off|Auto`.

"Editor" shows the labyrinth from above. Draw walls, columns and cones, select and move them, turn
walls in steps of 15°, set length, radius and texture. It starts with the labyrinth that is loaded;
the originals are not overwritten, a copy gets a new name. Your own labyrinths are stored in the
browser or app and appear in the list. "Import" reads an IV file, "Export" writes one in the layout
of the original. The original had no editor.

## Differences from the original
- The robot is selected at start, the original needs M and R first
- The overview camera follows the robot
- Turning and moving a joint by hand stop for a moment at every right angle
- The exit key E is gone
- The ball is visible all the time and stays where it is put down
- T and P instead of A, J and 1 or 2
- A labyrinth can also be chosen from a list
- EXIT closes the terminal window instead of ending the program
- Your own labyrinths can be drawn in the editor
- Loading a labyrinth puts B.A.R.T and the ball on free spots
- Wall textures repeat along the wall instead of being stretched over it
- The searches draw the way; during a search in a labyrinth the camera does not follow
- Instead of looking up objects that share a corner, the searches follow the joined outlines

## Status
All phases are done: the free-standing robot with its arm, picking up a ball, the 22 labyrinths of
the original, the five search strategies of chapter 7, terminal window, console and labyrinth editor.
Phases and decisions are listed in [ToDo.md](ToDo.md), pictures of every phase in the
[wiki](https://github.com/bart4223/B.A.R.T2/wiki). The open points of chapter 8 of the thesis
(detection in 3D space, inclined planes, holes) are not part of it.

## Development
```
npm test        # core tests, Node 22
npm run check   # type check
npm run gifs    # the pictures of the wiki (needs Python with playwright and pillow)
```

## Technology
- TypeScript, esbuild builds a single file, `dist/BART.html`
- Core without DOM in `src/core` (IV reader, scene, joints, movement, kinematics, ball, collisions, planner, labyrinths, searches, terminal menus, console commands, editor), tested with node:test
- 3D with three.js, the robot model is read from the original `bart.iv`
- The wiki pictures are shot from the built app by `tools/make_gifs.py`; the text of the wiki is in `wiki.md`
