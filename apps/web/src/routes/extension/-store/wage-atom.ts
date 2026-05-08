import { atom } from "jotai";

export const MIN_WAGE = 12;
export const MAX_WAGE = 120;
export const DEFAULT_WAGE = 25;

// Animation sequence: MIN_WAGE → ANIMATION_PEAK → DEFAULT_WAGE
export const ANIMATION_START = MIN_WAGE;
export const ANIMATION_PEAK = 75;
export const ANIMATION_SETTLE = DEFAULT_WAGE;

// Timing (ms) — easy to tweak
export const ANIMATION_DELAY = 400;
export const ANIMATION_PHASE1_DURATION = 1400; // Ramp up
export const ANIMATION_HOLD_DURATION = 500; // Pause at peak
export const ANIMATION_PHASE2_DURATION = 1100; // Settle down

export const COOKIE_NAME = "wageslav3_intro_seen";
// Set to true to start checking/writing the cookie
export const ENABLE_INTRO_COOKIE = false;

export const hourlyWageAtom = atom(DEFAULT_WAGE);
