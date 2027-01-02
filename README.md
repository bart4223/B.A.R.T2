# B.A.R.T – Mobile Autonomous Robot

A rebuild of the diploma thesis "Animation eines Beweglichen Autonomen RoboTers B.A.R.T mittels der
Graphikbibliothek Open Inventor" (Animation of a mobile autonomous robot B.A.R.T using the Open
Inventor graphics library, Halle, 7 March 2000) by Bart4223.

Original: https://github.com/bart4223/B.A.R.T

## What it is about
B.A.R.T is a mobile robot with a five-joint arm. It is meant to pick up a marked object in an unknown
environment and put it down at a chosen place. The original was written in C++ with Open Inventor and
ran on a Silicon Graphics O2 and on Windows 95.

## Status
Phase 1 is done and tested: B.A.R.T stands free on the floor, drives, turns on its rotation foot and
moves all five joints within their limits. Phase 2 is done and tested: B.A.R.T
picks up a ball and puts it down again. Phase 3 is done and tested: the 22 labyrinths
of the original can be loaded and driven by hand. Phase 4 is ready for testing: the five search
strategies of chapter 7 run in them. All phases and decisions are listed in [ToDo.md](ToDo.md).

## Build
```
npm install
npm test        # core tests, Node 22
npm run check   # type check
npm run build   # creates dist/BART.html
```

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

With "Latch arrows" one press on an arrow (key or button) keeps B.A.R.T driving or turning; the same
arrow, Space or Escape stops it, another arrow changes over. It also stops in front of a wall, for the
arm and when the window loses the focus. Joints still move only while an arrow is held.

"Drive speed" sets how fast B.A.R.T drives, turns, moves its rotation foot and searches. "Joint speed"
sets how fast the joints move, by hand, while gripping and on the way home. Both offer 0.5×, 1×, 2× and
4× and are remembered. The pause at a right angle stays the same.

All functions are also available as buttons in the toolbar at the top; position, heading, foot, arm and
ball are shown in a panel at the bottom right. The "Modern look" checkbox switches the window and the
3D scene (materials, shadows, neutral floor) and is remembered. Both looks follow the system's light or
dark setting.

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

## Differences from the original
- The robot is selected at start, the original needs M and R first
- The overview camera follows the robot
- Turning and moving a joint by hand stop for a moment at every right angle
- The exit key E is gone
- The ball is visible all the time and stays where it is put down
- T and P instead of A, J and 1 or 2
- A labyrinth is chosen from a list instead of typing its file name
- Loading a labyrinth puts B.A.R.T and the ball on free spots
- Wall textures repeat along the wall instead of being stretched over it
- The searches draw the way; during a search in a labyrinth the camera does not follow
- Instead of looking up objects that share a corner, the searches follow the joined outlines

## Technology
- TypeScript, esbuild builds a single file, `dist/BART.html`
- Core without DOM in `src/core` (IV reader, scene, joints, movement, kinematics, ball, collisions, planner, labyrinths, searches), tested with node:test
- 3D with three.js, the robot model is read from the original `bart.iv`
