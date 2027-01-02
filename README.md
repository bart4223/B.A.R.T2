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
of the original can be loaded and driven by hand. All phases and decisions are listed in [ToDo.md](ToDo.md).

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
| V | camera: overview or robot view |

With "Latch arrows" one press on an arrow (key or button) keeps B.A.R.T driving or turning; the same
arrow, Space or Escape stops it, another arrow changes over. It also stops in front of a wall, for the
arm and when the window loses the focus. Joints still move only while an arrow is held.

"Speed" sets how fast B.A.R.T moves (0.5×, 1×, 2× or 4×): driving, turning, the joints, the rotation
foot and the automatic arm movements. The pause at a right angle stays the same.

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

## Technology
- TypeScript, esbuild builds a single file, `dist/BART.html`
- Core without DOM in `src/core` (IV reader, scene, joints, movement, kinematics, ball, collisions, planner, labyrinths), tested with node:test
- 3D with three.js, the robot model is read from the original `bart.iv`
