
import { useEffect, useState } from "react";

export type WellnessData = {
  date: string;
  steps: number;
  stepTarget: number;
  sleepHours: number;
  sleepTarget: number;
};

const STORAGE_KEY = "lifeadmin_wellness";

function getToday(): string {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-");
}

function readWellness(): WellnessData {
  const today = getToday();

  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {
      const parsed = JSON.parse(saved) as WellnessData;

      if (parsed.date === today) {
        return {
          date: today,
          steps: Math.max(0, Number(parsed.steps) || 0),
          stepTarget:
            Number.isFinite(parsed.stepTarget) && parsed.stepTarget > 0
              ? parsed.stepTarget
              : 8000,
          sleepHours: Math.max(
            0,
            Math.min(24, Number(parsed.sleepHours) || 0)
          ),
          sleepTarget:
            Number.isFinite(parsed.sleepTarget) && parsed.sleepTarget > 0
              ? parsed.sleepTarget
              : 8
        };
      }

      // Start a fresh daily record while keeping the user's targets.
      return {
        date: today,
        steps: 0,
        stepTarget:
          Number.isFinite(parsed.stepTarget) && parsed.stepTarget > 0
            ? parsed.stepTarget
            : 8000,
        sleepHours: 0,
        sleepTarget:
          Number.isFinite(parsed.sleepTarget) && parsed.sleepTarget > 0
            ? parsed.sleepTarget
            : 8
      };
    }
  } catch (error) {
    console.error("Could not read wellness data:", error);
  }

  return {
    date: today,
    steps: 0,
    stepTarget: 8000,
    sleepHours: 0,
    sleepTarget: 8
  };
}

function saveWellness(data: WellnessData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  window.dispatchEvent(new Event("wellness-updated"));
}

export function useWellness() {
  const [wellness, setWellness] = useState<WellnessData>(
    () => readWellness()
  );

  useEffect(() => {
    function refresh() {
      setWellness(readWellness());
    }

    window.addEventListener("wellness-updated", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      window.removeEventListener("wellness-updated", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  function update(patch: Partial<WellnessData>) {
    const updated = {
      ...readWellness(),
      ...patch,
      date: getToday()
    };

    saveWellness(updated);
    setWellness(updated);
  }

  function addSteps(amount: number) {
    update({
      steps: Math.max(0, readWellness().steps + amount)
    });
  }

  function setSteps(value: number) {
    update({ steps: Math.max(0, value) });
  }

  function setStepTarget(value: number) {
    update({ stepTarget: Math.max(1, value) });
  }

  function setSleepHours(value: number) {
    update({
      sleepHours: Math.max(0, Math.min(24, value))
    });
  }

  function setSleepTarget(value: number) {
    update({ sleepTarget: Math.max(1, Math.min(24, value)) });
  }

  // Rough estimate only: approximately 0.04 kcal per step.
  const caloriesBurnt = Math.round(wellness.steps * 0.04);

  return {
    steps: wellness.steps,
    stepTarget: wellness.stepTarget,
    sleepHours: wellness.sleepHours,
    sleepTarget: wellness.sleepTarget,
    caloriesBurnt,
    addSteps,
    setSteps,
    setStepTarget,
    setSleepHours,
    setSleepTarget
  };
}
