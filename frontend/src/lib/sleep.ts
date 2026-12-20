
import { useSyncExternalStore } from "react";

type SleepState = {
  sleepHours: number;
  sleepTarget: number;
};

const STORAGE_KEY = "lifeadmin_sleep";

function loadSleepState(): SleepState {
  const defaults: SleepState = {
    sleepHours: 7,
    sleepTarget: 8,
  };

  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return defaults;

    const parsed = JSON.parse(saved);

    return {
      sleepHours:
        Number.isFinite(Number(parsed.sleepHours)) &&
        Number(parsed.sleepHours) >= 0 &&
        Number(parsed.sleepHours) <= 24
          ? Number(parsed.sleepHours)
          : defaults.sleepHours,

      sleepTarget:
        Number.isFinite(Number(parsed.sleepTarget)) &&
        Number(parsed.sleepTarget) >= 1 &&
        Number(parsed.sleepTarget) <= 24
          ? Number(parsed.sleepTarget)
          : defaults.sleepTarget,
    };
  } catch {
    return defaults;
  }
}

let sleepState = loadSleepState();

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return sleepState;
}

function updateSleepState(updates: Partial<SleepState>) {
  sleepState = {
    ...sleepState,
    ...updates,
  };

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(sleepState)
    );
  } catch (error) {
    console.error("Could not save sleep information:", error);
  }

  listeners.forEach(listener => listener());
}

export function useSleep() {
  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot
  );

  return {
    sleepHours: state.sleepHours,
    sleepTarget: state.sleepTarget,

    setSleepHours: (hours: number) => {
      if (
        Number.isFinite(hours) &&
        hours >= 0 &&
        hours <= 24
      ) {
        updateSleepState({ sleepHours: hours });
      }
    },

    setSleepTarget: (target: number) => {
      if (
        Number.isFinite(target) &&
        target >= 1 &&
        target <= 24
      ) {
        updateSleepState({ sleepTarget: target });
      }
    },
  };
}
