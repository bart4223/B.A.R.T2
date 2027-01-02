# B.A.R.T – Rebuild  ·  Status: phases 0–6 done, 7–9 planned

Author: Bart4223
Original: https://github.com/bart4223/B.A.R.T (C++ / Open Inventor, 1999/2000) and the diploma thesis of 7 March 2000

## Goal
B.A.R.T runs again: a mobile robot with an arm that moves in an unknown environment, picks up a
marked object and puts it down at a chosen place. As a Mac app.

## Scope
- The original first: same dimensions, same labyrinths, same algorithms, same controls
- The open points from chapter 8 of the thesis (holes, inclined planes, detection in 3D space) follow in phases 7–9

## Technology
- TypeScript, esbuild builds a single HTML file (dist/BART.html)
- Core without DOM (IV parser, world, collision, kinematics, planning), tested with node:test
- 3D with three.js
- The original IV files are read directly, textures are converted from SGI format to PNG
- Based on src/x86 and src/Unix (differences are checked in Phase 1)

## What the original contains
- Code: main, control, ability, objects
- Robot: bart.iv; terminal and menus: terminal.iv, screen_*.iv; draggers: *_dragger.iv
- 22 labyrinths (laby1–10, laby+1–12), 8 textures

## Phases and milestones
As in the original, the free-standing robot comes first, then its environment.

| Phase | Content | Milestone | Status |
|---|---|---|---|
| 0 | Read the original, plan | Plan agreed | done |
| 1 | Free-standing B.A.R.T: model from bart.iv, five joints with limits, driving, turning with the rotation foot, keyboard, both cameras | B.A.R.T can be moved freely | done |
| 2 | Kinematics: forward and inverse, ball as target (dragger) | Pick up and put down the ball | done |
| 2b | Extra: arm avoids collisions with the robot and the ball (switch) | The arm grips without touching anything | done |
| 3 | Labyrinths: load IV files, collision | All 22 labyrinths, drivable by hand | done |
| 4 | Cave explorer, cave explorer+, Pledge, Bug, Corner | Examples from chapter 7 reproduced | done |
| 5 | Terminal window as in the original, console, labyrinth editor (modern look and dark mode already done in phase 1) | Fully usable | done |
| 5b | Extras: terminal in double size, Application.Dark, suggestions in the console, Reset view | On request | done |
| 6 | README, wiki with one GIF per phase | Published | done |
| 7 | Holes in the floor: load, draw and edit them; B.A.R.T feels the edge and does not fall in; the searches treat it like a wall | All searches get past a hole | planned |
| 8 | Inclined planes: ramps in labyrinth and editor; B.A.R.T tilts with the floor while driving, arm and ball follow | Up and down a ramp, ball picked up on it | planned |
| 9 | Detection in 3D space: feel obstacles at any height, not only in the (x,y) plane (low steps, overhanging beams) | B.A.R.T passes under a beam with the arm folded and stops with it raised | planned |

The third point of chapter 8, obstacles that are not parallel to the axes, is already covered: walls can stand at any angle (phase 3, editor in phase 5).

## Found in the old code
| Place | Finding | Fix |
|---|---|---|
| Rotation_Koord | The angle is never set for points exactly in +X direction (dy = 0, dx > 0) | use atan2 |
| Load_Labyrinth | The 10-character buffer is one too small for "laby+10.iv" to "laby+12.iv" | gone in the rebuild |
| Calculate_Tool_Point_IKP | c3 = 0 (elbow at 90°) is rejected as unsolvable | fix, with test |
| Reset_Robot_Joints | Joint 4 takes the shortest way back and can turn through its blocked range | fixed in src/core/joints.ts, with test |
| Test_Calculate_Arm_Parameters | Joint 3 is also allowed in a mirrored range around π, only the arm length is checked | fixed in src/core/joints.ts |
| Robot_TakeONOFF_TargetObjekt | A ball that is put down disappears from the scene | the ball stays, in src/core/ball.ts |
| Set_Point_Matrix | The height ignores that the rotation foot lifts the robot | lift is subtracted, with test |
| Calculate_Tool_Koord | acos(cos(θ2+θ3)) loses the sign of the angle | the angles are added directly |
| Calculate_Tool_Point_IKP | Solutions under the chassis are accepted, the arm goes through the robot | refused |
| Cave explorer+, Pledge | The angle counter is a floating point number compared exactly with 0 | tolerance, in src/core/search.ts, with test |
| Calculate_Turn_Point | Each object is treated on its own, shared corners are looked up by exact equality; at a corner the order of the objects can decide wrongly (thesis 7.2.2) | the joined outlines of all walls are followed |
| screen_load.iv | The label of key 5 is named like that of key 1, a click on the digit types 1 | fixed in src/ui/terminalView.ts |

## Decisions
- Errors in the original are fixed and documented in the table above
- The free-standing robot comes first, the labyrinths later
