// The five joints of B.A.R.T: limits, single steps and the way back to the home position.
// Angles are kept in 0 ... 2*PI as in the original, index 0 = joint 1.

const TWO_PI = 2 * Math.PI;

// Construction data from ability.h
const L3 = 44;
const TAU = 24;
const LINE_B = 24;
const MIN_LINE_A = 4.1;
const MAX_LINE_A = 42;

export const STEP_JOINT = 0.05;
export const HOME: readonly number[] = [0, 0, 0, Math.PI / 2, 0];

export function normalize(angle: number): number {
  const a = angle % TWO_PI;
  return a < 0 ? a + TWO_PI : a;
}

// Angle with sign, -PI ... PI
export function signed(angle: number): number {
  const a = normalize(angle);
  return a > Math.PI ? a - TWO_PI : a;
}

// Length of the second power arm depending on joint 3
export function lineA(theta3: number): number {
  const gamma = Math.PI / 2 + theta3;
  return Math.sqrt(TAU * TAU + L3 * L3 - 2 * TAU * L3 * Math.cos(gamma)) - LINE_B;
}

// Tilt of the second power arm depending on joint 3
export function eta(theta3: number): number {
  const length = lineA(theta3) + LINE_B;
  return Math.PI / 2 - Math.acos((L3 * L3 - TAU * TAU - length * length) / (-2 * length * TAU));
}

export function isAllowed(index: number, angle: number): boolean {
  const a = normalize(angle);
  switch (index) {
    case 1:
      return a <= Math.PI / 2 || a >= 5.8;
    case 2: {
      // The arm length alone also allows the mirrored range around PI,
      // which can never be reached from the home position
      if (Math.abs(signed(a)) > Math.PI / 2) return false;
      const line = lineA(a);
      return line >= MIN_LINE_A && line <= MAX_LINE_A;
    }
    case 3:
      return a <= 2.75 || a >= 3.53;
    default:
      return true;
  }
}

const QUARTER = Math.PI / 2;

// A step by hand that would reach or pass a right angle ends exactly on it
export function snapStep(angle: number, direction: 1 | -1, step: number): { angle: number; onMark: boolean } {
  const quarters = angle / QUARTER;
  const mark = direction > 0 ? Math.floor(quarters + 1e-6) + 1 : Math.ceil(quarters - 1e-6) - 1;
  if (direction * (mark - quarters) * QUARTER <= step + 1e-9) return { angle: (((mark % 4) + 4) % 4) * QUARTER, onMark: true };
  return { angle: normalize(angle + direction * step), onMark: false };
}

// One manual step. At a limit the joint stays where it is.
export function stepJoint(index: number, angle: number, direction: 1 | -1): number {
  const next = snapStep(angle, direction, STEP_JOINT).angle;
  return isAllowed(index, next) ? next : angle;
}

// Way from an angle to a target.
// Joints 1 and 5 are free and take the shortest way.
// Joints 2, 3 and 4 have a blocked range around PI. They are driven using signed
// angles, and that way never leads through the blocked range.
export function travel(index: number, from: number, to: number): number {
  if (index === 0 || index === 4) return signed(to - from);
  return signed(to) - signed(from);
}

// One tick of the way back, all joints at the same time
export function stepTowards(angles: readonly number[], target: readonly number[] = HOME): number[] {
  return angles.map((angle, i) => {
    const way = travel(i, angle, target[i]);
    if (Math.abs(way) <= STEP_JOINT) return target[i];
    return normalize(angle + Math.sign(way) * STEP_JOINT);
  });
}

export function atTarget(angles: readonly number[], target: readonly number[] = HOME): boolean {
  return angles.every((angle, i) => angle === target[i]);
}
