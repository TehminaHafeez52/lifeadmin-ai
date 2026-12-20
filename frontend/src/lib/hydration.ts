
import { useEffect, useState } from "react";

export type HydrationData = {
  date: string;
  glasses: number;
  target: number;
};

const STORAGE_KEY = "lifeadmin_hydration";

function getToday(): string {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-");
}

function readHydration(): HydrationData {
  const today = getToday();

  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {
      const parsed = JSON.parse(saved) as HydrationData;

      const target =
        Number.isFinite(parsed.target) && parsed.target >= 1
          ? Math.min(parsed.target, 20)
          : 8;

      // Start a fresh intake count on a new day.
      if (parsed.date !== today) {
        const freshData = {
          date: today,
          glasses: 0,
          target
        };

        localStorage.setItem(STORAGE_KEY, JSON.stringify(freshData));
        return freshData;
      }

      return {
        date: today,
        glasses: Math.max(0, Number(parsed.glasses) || 0),
        target
      };
    }
  } catch (error) {
    console.error("Could not read hydration data:", error);
  }

  return {
    date: today,
    glasses: 0,
    target: 8
  };
}

function saveHydration(data: HydrationData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  window.dispatchEvent(new Event("hydration-updated"));
}

export function useHydration() {
  const [hydration, setHydration] = useState<HydrationData>(
    () => readHydration()
  );

  useEffect(() => {
    function refresh() {
      setHydration(readHydration());
    }

    window.addEventListener("hydration-updated", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      window.removeEventListener("hydration-updated", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  function updateGlasses(amount: number) {
    const current = readHydration();

    const updated = {
      ...current,
      glasses: Math.max(0, current.glasses + amount)
    };

    saveHydration(updated);
    setHydration(updated);
  }

  function updateTarget(target: number) {
    const current = readHydration();

    const updated = {
      ...current,
      target: Math.max(1, Math.min(20, target))
    };

    saveHydration(updated);
    setHydration(updated);
  }

  return {
    waterGlasses: hydration.glasses,
    waterTarget: hydration.target,
    addGlass: () => updateGlasses(1),
    removeGlass: () => updateGlasses(-1),
    setWaterTarget: updateTarget
  };
}
