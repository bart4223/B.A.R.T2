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
Phase 0 (plan) is done. Phase 1 (moving B.A.R.T free-standing) has started: the joints and their
limits are implemented and tested (`npm test`, Node 22). All phases and decisions are listed in
[ToDo.md](ToDo.md).

## Controls (planned for Phase 1, same keys as the original)
| Key | Action |
|---|---|
| M | manual mode |
| J, then 1–5 | select a joint |
| ← → | move the selected joint |
| R | move the robot |
| ↑ ↓ | forward and backward |
| ← → | turn (the rotation foot extends first) |
| X | arm back to its home position |
| V | camera: overview or robot view |

## Technology (planned)
- TypeScript, esbuild builds a single file, `dist/BART.html`
- Core without DOM (IV parser, joints, movement), tested with node:test
- 3D with three.js, the robot model comes from the original `bart.iv`
