/* ---------- Feinabstimmung für Drift und Geschwindigkeitsgefühl ----------
   Alle Werte hier lassen sich ohne Eingriff in die Physik ändern. */
export const DRIFT = {
  minStart: 70,            // Mindesttempo, um einen Drift zu starten
  minKeep: 55,             // unter diesem Tempo endet der Drift ohne Boost
  steerStart: 0.4,         // so stark muss gelenkt werden, damit der Drift beginnt
  lvlTimes: [0.6, 1.3, 2.2],      // Sekunden bis Stufe 1 (blau), 2 (orange), 3 (violett)
  boostTimes: [0.6, 1.1, 1.7],    // Boost-Dauer beim Loslassen je Stufe
  lock: 0.3,               // Sperre nach einem Drift, gegen kurzes Antippen
  angBase: 0.3,            // Grund-Driftwinkel (Bogenmaß)
  angSteer: 0.2,           // zusätzlicher Winkel, wenn stärker in die Driftrichtung gelenkt wird
  angMin: 0.12,            // kleinster Winkel, damit der Drift beim Gegenlenken nicht von allein endet
  angTau: 0.12,            // Zeitkonstante, mit der der Winkel dem Ziel folgt
  angOutTau: 0.2,          // Zeitkonstante beim Beenden
  velShare: 0.5,           // Anteil des Winkels, um den die Fahrtrichtung nach außen rutscht
  visShare: 0.5,           // Anteil des Winkels, um den die Nase optisch weiter hineinzeigt
  turnIn: 1.35,            // Lenkfaktor in Driftrichtung
  turnOut: 0.8,            // Lenkfaktor gegen die Driftrichtung
  gripMul: 0.75,           // Grip während des Drifts (davor beim Bremsen 0,5)
  speedFrac: 0.92,         // im Drift wird dieses Tempo gehalten (Anteil des Zieltempos)
  bleed: 8,                // höchster Tempoverlust im Drift pro Sekunde
  hopT: 0.15, hopH: 2,     // Startruck: Dauer und Höhe (nur Optik)
  grassMax: 0.4,           // so lange darf der Drift im Gras bleiben
  tilt: 0.14               // Neigung der Karosserie nach außen
};
export const DRIFT_COLORS = [0xe8e8e8, 0x4fd8ff, 0xffa030, 0xb36bff];
export const DRIFT_CSS = ['255,255,255', '79,216,255', '255,160,48', '179,107,255'];

export const SPEEDFX = {
  fovSpeed: 12,            // FOV-Zuwachs bei Höchsttempo (vorher 7)
  fovBoost: 10, fovNitro: 5, fovMax: 24,
  camNear: 8, camLow: 4,   // Kamera rückt bei hohem Tempo näher und tiefer
  camStart: 0.8,           // ab diesem Tempoanteil beginnt der Effekt
  driftCam: 0.12,          // Kameraschwenk in Driftrichtung (Bogenmaß, höchstens)
  shakeFast: 0.4, shakeBoost: 1.2, shakeLvl3: 0.8, shakeMax: 1.6,
  linesMin: 14, linesMax: 30, lineAlpha: 0.35, lineAlphaBoost: 0.5,
  vignette: 0.35
};
