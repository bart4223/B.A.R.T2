// Die fuenf Gelenke von B.A.R.T: Grenzen, Einzelschritt und Rueckfahrt in die Grundstellung.
// Winkel werden wie im Original im Bereich 0 ... 2*PI gefuehrt, Index 0 = Gelenk 1.

const TWO_PI = 2 * Math.PI;

// Konstruktionsdaten aus ability.h
const L3 = 44;
const TAU = 24;
const LINE_B = 24;
const MIN_LINE_A = 4.1;
const MAX_LINE_A = 42;

export const STEP_JOINT = 0.05;
export const START: readonly number[] = [0, 0, 0, Math.PI / 2, 0];

export function normalize(angle: number): number {
  const a = angle % TWO_PI;
  return a < 0 ? a + TWO_PI : a;
}

// Winkel mit Vorzeichen, -PI ... PI
export function signed(angle: number): number {
  const a = normalize(angle);
  return a > Math.PI ? a - TWO_PI : a;
}

// Laenge des zweiten Kraftarms in Abhaengigkeit von Gelenk 3
export function lineA(theta3: number): number {
  const gamma = Math.PI / 2 + theta3;
  return Math.sqrt(TAU * TAU + L3 * L3 - 2 * TAU * L3 * Math.cos(gamma)) - LINE_B;
}

export function isAllowed(index: number, angle: number): boolean {
  const a = normalize(angle);
  switch (index) {
    case 1:
      return a <= Math.PI / 2 || a >= 5.8;
    case 2: {
      // Die Armlaenge allein erlaubt auch den gespiegelten Bereich um PI,
      // der von der Grundstellung aus nie erreichbar ist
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

// Ein Schritt von Hand. An einer Grenze bleibt das Gelenk stehen.
export function stepJoint(index: number, angle: number, direction: 1 | -1): number {
  const next = normalize(angle + direction * STEP_JOINT);
  return isAllowed(index, next) ? next : angle;
}

// Weg von einem Winkel zum Ziel.
// Gelenk 1 und 5 sind frei und nehmen den kuerzesten Weg.
// Gelenk 2, 3 und 4 haben einen Sperrbereich um PI herum. Sie werden deshalb ueber
// Winkel mit Vorzeichen gefahren, dieser Weg fuehrt nie durch den Sperrbereich.
export function travel(index: number, from: number, to: number): number {
  if (index === 0 || index === 4) return signed(to - from);
  return signed(to) - signed(from);
}

// Ein Takt der Rueckfahrt in die Grundstellung, alle Gelenke gleichzeitig.
export function stepTowards(angles: readonly number[], target: readonly number[] = START): number[] {
  return angles.map((angle, i) => {
    const way = travel(i, angle, target[i]);
    if (Math.abs(way) <= STEP_JOINT) return target[i];
    return normalize(angle + Math.sign(way) * STEP_JOINT);
  });
}

export function atTarget(angles: readonly number[], target: readonly number[] = START): boolean {
  return angles.every((angle, i) => angle === target[i]);
}
