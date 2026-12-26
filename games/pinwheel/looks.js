// How each galaxy is photographed. bulge and dust scale what the plate shows; home is where the camera rests.
export const LOOKS = {
  home: { bulge: 1, dust: 1, sky: [[0.0036, 0.0042, 0.0066], [0.0092, 0.0076, 0.0072]], young: 0.35, kind: 0, home: { tilt: 0.62, az: -0.9, roll: 0.42, zoom: 1, x: 0, y: 0 } },
  ragged: { bulge: 0.02, dust: 0.45, sky: [[0.0024, 0.0040, 0.0078], [0.0042, 0.0074, 0.0118]], young: 0.9, kind: 1, home: { tilt: 0.42, az: 0.6, roll: -0.2, zoom: 1.12, x: 0.04, y: -0.03 } },
  windward: { bulge: 1.7, dust: 0.9, sky: [[0.0090, 0.0068, 0.0052], [0.0165, 0.0120, 0.0084]], young: 0.12, kind: 2, crowd: true, home: { tilt: 1.02, az: -0.5, roll: 0.3, zoom: 0.72, x: 0, y: 0 } },
  pair: { bulge: 1.1, dust: 1.1, sky: [[0.0046, 0.0036, 0.0072], [0.0094, 0.0066, 0.0096]], young: 0.4, kind: 3, home: { tilt: 0.5, az: -0.9, roll: 0.1, zoom: 0.55, x: 0, y: 0 } },
};
