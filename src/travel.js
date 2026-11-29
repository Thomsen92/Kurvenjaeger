/* Mehr Strecke pro Sekunde, ohne den angezeigten Tachowert zu verändern. */
export const TRAVEL_SCALE = 1.18;
export const travelStep = (speed, dt) => speed * dt * TRAVEL_SCALE;
