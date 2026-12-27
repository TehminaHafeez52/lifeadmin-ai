
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Heart,
  Footprints,
  Moon,
  Droplets,
  Target,
  TrendingUp,
  Utensils,
  Plus,
  Trash2,
  Sparkles,
  Search,
  Save,
  Apple,
} from "lucide-react";
import { useHydration } from "../lib/hydration";
import { useWellness } from "../lib/wellness";
import { supabase } from "../lib/supabase";
import {
  foodDatabase,
  estimateNutrition,
  type FoodItem,
} from "../foodDatabase";

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || ""
).replace(/\/$/, "");

type MealType = "breakfast" | "lunch" | "dinner" | "snack";

interface MealEntry {
  id?: string;
  food_name: string;
  quantity: number;
  unit: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  meal_type: MealType;
}

interface NutritionTotals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

const emptyTotals: NutritionTotals = {
  calories: 0,
  protein_g: 0,
  carbs_g: 0,
  fat_g: 0,
  fiber_g: 0,
};

const mealLabels: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
};

const getLocalDate = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};



async function readApiResponse(response: Response): Promise<any> {
  const text = await response.text();

  // Some successful backend endpoints return no response body.
  // Treat an empty successful response as an empty object.
  if (!text.trim()) {
    if (response.ok) {
      return {};
    }

    throw new Error(
      `The server returned an empty response (HTTP ${response.status}).`
    );
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `The server returned an invalid response (HTTP ${response.status}). Please check the backend API.`
    );
  }
}

  const text = await response.text();

  // Some successful backend endpoints return no response body.
  // Treat an empty successful response as an empty object.
  if (!text.trim()) {
    if (response.ok) {
      return {};
    }

    throw new Error(
      `The server returned an empty response (HTTP ${response.status}).`
    );
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `The server returned an invalid response (HTTP ${response.status}). Please check the backend API.`
    );
  }
}

  const text = await response.text();

  if (!text.trim()) {
    throw new Error(
      `The server returned an empty response (HTTP ${response.status}). Check the backend server.`
    );
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `The server returned an invalid response (HTTP ${response.status}). Please check the backend API and Vite proxy.`
    );
  }
}

/* --------------------------------------------------
   AI NUTRITION CONTENT FORMATTER

   Converts AI strings, arrays and objects into
   readable paragraphs, lists and structured cards.
-------------------------------------------------- */

function NutritionContent({ content }: { content: any }) {
  let value = content;

  // Sometimes the AI returns JSON as a string.
  if (typeof value === "string") {
    const trimmed = value.trim();

    if (
      (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
      (trimmed.startsWith("{") && trimmed.endsWith("}"))
    ) {
      try {
        value = JSON.parse(trimmed);
      } catch {
        // Keep original text if parsing fails.
      }
    }
  }

  const formatLabel = (key: string) =>
    key
      .replace(/_/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/\b\w/g, letter => letter.toUpperCase());

  const renderValue = (item: any): ReactNode => {
    if (item === null || item === undefined || item === "") {
      return null;
    }

    if (
      typeof item === "string" ||
      typeof item === "number" ||
      typeof item === "boolean"
    ) {
      return <span>{String(item)}</span>;
    }

    if (Array.isArray(item)) {
      if (item.length === 0) return null;

      const simpleArray = item.every(
        entry =>
          typeof entry === "string" ||
          typeof entry === "number"
      );

      if (simpleArray) {
        return (
          <ul
            style={{
              paddingLeft: "22px",
              margin: "8px 0",
            }}
          >
            {item.map((entry, index) => (
              <li
                key={index}
                style={{ marginBottom: "7px", lineHeight: 1.6 }}
              >
                {String(entry)}
              </li>
            ))}
          </ul>
        );
      }

      return (
        <div
          style={{
            display: "grid",
            gap: "12px",
            marginTop: "10px",
          }}
        >
          {item.map((entry, index) => (
            <div
              key={index}
              style={{
                padding: "14px",
                borderRadius: "12px",
                background:
                  "var(--card-bg, rgba(128,128,128,0.07))",
                border:
                  "1px solid var(--border-color, rgba(128,128,128,0.18))",
              }}
            >
              {renderValue(entry)}
            </div>
          ))}
        </div>
      );
    }

    if (typeof item === "object") {
      return (
        <div style={{ display: "grid", gap: "10px" }}>
          {Object.entries(item).map(([childKey, childValue]) => {
            if (
              childValue === null ||
              childValue === undefined ||
              childValue === ""
            ) {
              return null;
            }

            const isSimple =
              typeof childValue === "string" ||
              typeof childValue === "number" ||
              typeof childValue === "boolean";

            return (
              <div key={childKey}>
                {isSimple ? (
                  <div style={{ lineHeight: 1.7 }}>
                    <strong>{formatLabel(childKey)}: </strong>
                    {String(childValue)}
                  </div>
                ) : (
                  <div>
                    <strong
                      style={{
                        display: "block",
                        marginBottom: "6px",
                      }}
                    >
                      {formatLabel(childKey)}
                    </strong>
                    {renderValue(childValue)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    return null;
  };

  return (
    <div style={{ lineHeight: 1.7 }}>
      {renderValue(value)}
    </div>
  );
}

/* --------------------------------------------------
   WELLNESS PAGE
-------------------------------------------------- */

function WellnessPage() {
  const {
  steps,
  stepTarget,
  sleepHours,
  sleepTarget,
  setSteps,
  setStepTarget,
  setSleepHours,
  setSleepTarget
} = useWellness();

  const {
    waterGlasses,
    waterTarget,
    addGlass,
    removeGlass,
    setWaterTarget,
  } = useHydration();

  const waterProgress =
    waterTarget > 0
      ? Math.round((waterGlasses / waterTarget) * 100)
      : 0;

  const sleepProgress =
    sleepTarget > 0
      ? Math.min(Math.round((sleepHours / sleepTarget) * 100), 100)
      : 0;
      const remainingSleep = Math.max(0, sleepTarget - sleepHours);

const sleepFeedback =
  remainingSleep > 0
    ? `You need another ${remainingSleep.toFixed(1)} hours of rest to reach your daily sleep target. Try to get some extra rest when possible.`
    : sleepHours === sleepTarget
      ? "Wonderful! You have achieved your sleep target. Keep maintaining a consistent sleep routine."
      : "Excellent! You have met your sleep target. Remember that consistent, quality sleep is important for your overall wellbeing.";

const sleepHealthMessage =
  sleepHours < 6
    ? "Your body and brain need sufficient sleep to recover. Too little sleep can affect concentration, mood, memory and immunity. Try to establish a relaxing bedtime routine."
    : sleepHours < sleepTarget
      ? "Sleep supports memory, learning, emotional balance, metabolism and immune function. You are making progress, but try to get enough rest to meet your sleep goal."
      : "Great work! Adequate sleep supports brain function, memory, emotional wellbeing, immune health and physical recovery. Keep following a consistent sleep schedule.";

  const progress =
    stepTarget > 0
      ? Math.min(Math.round((steps / stepTarget) * 100), 100)
      : 0;

  const hydrationMessage =
    waterGlasses >= waterTarget
      ? "Amazing! You've achieved your hydration goal. Keep taking care of yourself! 💧"
      : "Every glass counts. You're making progress, so keep going! 🌸";

  // Meals and nutrition
  const [mealDate, setMealDate] = useState(getLocalDate());
  const [mealType, setMealType] = useState<MealType>("breakfast");
  const [searchFood, setSearchFood] = useState("");
  const [selectedFoodId, setSelectedFoodId] = useState("");
  const [quantity, setQuantity] = useState(1);

  const [draftMeals, setDraftMeals] = useState<MealEntry[]>([]);
  const [savedMeals, setSavedMeals] = useState<MealEntry[]>([]);
  const [loadingMeals, setLoadingMeals] = useState(false);
  const [savingMeals, setSavingMeals] = useState(false);
  const [generatingPlan, setGeneratingPlan] = useState(false);

  const [mealMessage, setMealMessage] = useState("");
  const [mealError, setMealError] = useState("");
  const [nutritionPlan, setNutritionPlan] = useState<any>(null);

  // Custom food fields
  const [showCustomFood, setShowCustomFood] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customServing, setCustomServing] = useState("1 serving");
  const [customCalories, setCustomCalories] = useState("0");
  const [customProtein, setCustomProtein] = useState("0");
  const [customCarbs, setCustomCarbs] = useState("0");
  const [customFat, setCustomFat] = useState("0");
  const [customFiber, setCustomFiber] = useState("0");

  const selectedFood = foodDatabase.find(
    food => food.id === selectedFoodId
  );

  const filteredFoods = foodDatabase.filter(food =>
    food.name.toLowerCase().includes(searchFood.toLowerCase())
  );

  const allMeals = [...savedMeals, ...draftMeals];

  const totals = useMemo(() => {
    return allMeals.reduce(
      (total, meal) => ({
        calories: total.calories + meal.calories,
        protein_g: total.protein_g + meal.protein_g,
        carbs_g: total.carbs_g + meal.carbs_g,
        fat_g: total.fat_g + meal.fat_g,
        fiber_g: total.fiber_g + meal.fiber_g,
      }),
      { ...emptyTotals }
    );
  }, [savedMeals, draftMeals]);

  const groupedMeals = (meal: MealType) =>
    allMeals.filter(item => item.meal_type === meal);

  // Get authenticated user's Supabase access token.
  const getAccessToken = async () => {
    if (!supabase) {
      throw new Error(
        "Supabase is not configured. Please check your frontend environment settings."
      );
    }

    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session?.access_token) {
      throw new Error(
        "Please sign in again to use your meal diary."
      );
    }

    return data.session.access_token;
  };

  // Load saved meals from backend.
  const loadMeals = async (date: string) => {
    setLoadingMeals(true);
    setMealError("");

    try {
      const token = await getAccessToken();

      const response = await fetch(
       `${API_BASE_URL}/api/meals?meal_date=${encodeURIComponent(date)}`
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail || `Could not load meals. HTTP ${response.status}`
        );
      }

      const entries: MealEntry[] = (data.meals || []).map(
        (item: any) => ({
          id: item.id ? String(item.id) : undefined,
          food_name: item.food_name,
          quantity: Number(item.quantity || 1),
          unit: item.unit || "serving",
          calories: Number(item.calories || 0),
          protein_g: Number(item.protein_g || 0),
          carbs_g: Number(item.carbs_g || 0),
          fat_g: Number(item.fat_g || 0),
          fiber_g: Number(item.fiber_g || 0),
          meal_type: item.meal_type as MealType,
        })
      );

      setSavedMeals(entries);
      setNutritionPlan(null);
    } catch (error) {
      setMealError(
        error instanceof Error
          ? error.message
          : "Could not load your meals."
      );
    } finally {
      setLoadingMeals(false);
    }
  };

  useEffect(() => {
    loadMeals(mealDate);
  }, [mealDate]);

  // Add food to temporary diary.
  const addFoodToDraft = (
    food: FoodItem,
    amount: number
  ) => {
    if (!Number.isFinite(amount) || amount <= 0) {
      setMealError("Please enter a valid portion quantity.");
      return;
    }

    const nutrition = estimateNutrition(food, amount);

    const entry: MealEntry = {
      food_name: food.name,
      quantity: amount,
      unit: food.serving,
      ...nutrition,
      meal_type: mealType,
    };

    setDraftMeals(previous => [...previous, entry]);
    setMealError("");
    setMealMessage(`${food.name} added to your meal.`);
    setSelectedFoodId("");
    setSearchFood("");
    setQuantity(1);
  };

  const addSelectedFood = () => {
    if (!selectedFood) {
      setMealError("Please select a food first.");
      return;
    }

    addFoodToDraft(selectedFood, quantity);
  };

  // Add manually entered food.
  const addCustomFood = () => {
    const name = customName.trim();

    const numbers = [
      customCalories,
      customProtein,
      customCarbs,
      customFat,
      customFiber,
    ].map(Number);

    if (!name || !customServing.trim()) {
      setMealError(
        "Please enter the food name and serving size."
      );
      return;
    }

    if (
      numbers.some(
        value => !Number.isFinite(value) || value < 0
      ) ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      setMealError(
        "Please enter valid non-negative nutrition values and a positive quantity."
      );
      return;
    }

    const customFood: FoodItem = {
      id: `custom-${Date.now()}`,
      name,
      category: "Custom food",
      serving: customServing.trim(),
      calories: numbers[0],
      protein_g: numbers[1],
      carbs_g: numbers[2],
      fat_g: numbers[3],
      fiber_g: numbers[4],
    };

    addFoodToDraft(customFood, quantity);

    setCustomName("");
    setCustomServing("1 serving");
    setCustomCalories("0");
    setCustomProtein("0");
    setCustomCarbs("0");
    setCustomFat("0");
    setCustomFiber("0");
    setShowCustomFood(false);
  };

  const removeDraftMeal = (index: number) => {
    setDraftMeals(previous =>
      previous.filter((_, i) => i !== index)
    );
  };

  // Save meals to backend.
  const saveMeals = async () => {
    if (draftMeals.length === 0) {
      setMealError("Add at least one food before saving.");
      return;
    }

    setSavingMeals(true);
    setMealError("");
    setMealMessage("");

    try {
      const token = await getAccessToken();

      const mealTypes = Array.from(
        new Set(draftMeals.map(item => item.meal_type))
      );

      for (const type of mealTypes) {
        const foods = draftMeals
          .filter(item => item.meal_type === type)
          .map(item => ({
            food_name: item.food_name,
            quantity: item.quantity,
            unit: item.unit,
            calories: item.calories,
            protein_g: item.protein_g,
            carbs_g: item.carbs_g,
            fat_g: item.fat_g,
            fiber_g: item.fiber_g,
          }));

        const response = await fetch(`${API_BASE_URL}/api/meals`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
          body: JSON.stringify({
            meal_type: type,
            meal_date: mealDate,
            foods,
          }),
        });

        const data = await readApiResponse(response);

        if (!response.ok) {
          throw new Error(
            data.detail ||
              `Could not save meals. HTTP ${response.status}.`
          );
        }
      }

      setDraftMeals([]);
      setMealMessage("Your meals have been saved successfully!");

      await loadMeals(mealDate);
    } catch (error) {
      setMealError(
        error instanceof Error
          ? error.message
          : "Could not save your meals."
      );
    } finally {
      setSavingMeals(false);
    }
  };

  // Generate personalized nutrition guidance.
  const generateNutritionPlan = async () => {
    setGeneratingPlan(true);
    setMealError("");
    setMealMessage("");

    try {
      const token = await getAccessToken();

      const response = await fetch(
        `${API_BASE_URL}/api/nutrition/plan?meal_date=${encodeURIComponent(mealDate)}`
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail ||
            `Could not generate your nutrition plan. HTTP ${response.status}.`
        );
      }

      setNutritionPlan(data);
      setMealMessage(
        "Your personalized nutrition guidance is ready."
      );
    } catch (error) {
      setMealError(
        error instanceof Error
          ? error.message
          : "Could not generate nutrition guidance."
      );
    } finally {
      setGeneratingPlan(false);
    }
  };

  const formatNumber = (value: number) =>
    Number(value || 0).toFixed(1).replace(/\.0$/, "");

  return (
    <div className="wellness-dashboard">
      <section className="welcome-section">
        <div>
          <div className="eyebrow">
            <Heart size={14} />
            YOUR PERSONAL WELLNESS SPACE
          </div>

          <h1>
            Your health, <span>your priority.</span>
          </h1>

          <p>
            Small healthy habits create meaningful changes.
          </p>
        </div>
      </section>

      <section className="stats-grid">
        {/* Daily Steps */}
        <div className="stat-card">
          <div className="stat-top">
            <span>Daily Steps</span>
            <Footprints size={19} />
          </div>

          <h2>{steps.toLocaleString()}</h2>
          <small>
            Target: {stepTarget.toLocaleString()} steps
          </small>

          <div className="progress-track">
            <div style={{ width: `${progress}%` }} />
          </div>

          <p>{progress}% of daily target completed</p>

          <label>
            Daily step target
            <select
              value={stepTarget}
              onChange={event =>
                setStepTarget(Number(event.target.value))
              }
            >
              <option value={6000}>6,000 steps</option>
              <option value={7000}>7,000 steps</option>
              <option value={8000}>8,000 steps</option>
              <option value={9000}>9,000 steps</option>
              <option value={10000}>10,000 steps</option>
            </select>
          </label>

          <button
            className="primary-button"
            onClick={() => setSteps(steps + 500)}
          >
            + Add 500 steps
          </button>
        </div>

        {/* Sleep Tracking */}
        <div className="stat-card">
          <div className="stat-top">
            <span>Sleep Tracking</span>
            <Moon size={19} />
          </div>

          <h2>
            {sleepHours.toFixed(1)} <small>hours</small>
          </h2>

          <small>Daily sleep goal: {sleepTarget} hours</small>

          <div className="progress-track">
            <div style={{ width: `${sleepProgress}%` }} />
          </div>

          <p>{sleepProgress}% of sleep target</p>
          <div
  className="wellness-tip"
  style={{ marginTop: "14px" }}
>
  <strong>🌙 Your sleep goal</strong>
  <p style={{ marginBottom: 0 }}>
    {sleepFeedback}
  </p>
</div>

<div
  className="wellness-tip"
  style={{ marginTop: "12px" }}
>
  <strong>✨ Why sleep matters</strong>
  <p style={{ marginBottom: 0 }}>
    {sleepHealthMessage}
  </p>
</div>

          <label>
            Sleep goal
            <select
              value={sleepTarget}
              onChange={event =>
                setSleepTarget(Number(event.target.value))
              }
            >
              <option value={6}>6 hours</option>
              <option value={7}>7 hours</option>
              <option value={8}>8 hours</option>
            </select>
          </label>

          <label>
            Hours slept
            <select
              value={sleepHours}
              onChange={event =>
                setSleepHours(Number(event.target.value))
              }
            >
              {Array.from(
                { length: 25 },
                (_, i) => i * 0.5
              ).map(hours => (
                <option key={hours} value={hours}>
                  {hours} hours
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Hydration */}
        <div className="stat-card">
          <div className="stat-top">
            <span>Hydration</span>
            <Droplets size={19} />
          </div>

          <h2>
            {waterGlasses} <small>/ {waterTarget} glasses</small>
          </h2>

          <small>Today's water intake goal</small>

          <div className="progress-track">
            <div
              style={{
                width: `${Math.min(waterProgress, 100)}%`,
              }}
            />
          </div>

          <p>{waterProgress}% of daily water goal</p>

          <label>
            Daily water goal (1–20 glasses)
            <input
              type="number"
              min="1"
              max="20"
              step="1"
              value={waterTarget}
              onChange={event => {
                const value = Number(event.target.value);

                if (
                  Number.isInteger(value) &&
                  value >= 1 &&
                  value <= 20
                ) {
                  setWaterTarget(value);
                }
              }}
            />
          </label>

          <div
            style={{
              display: "flex",
              gap: "10px",
              marginTop: "15px",
            }}
          >
            <button className="primary-button" onClick={addGlass}>
              + Add glass
            </button>

            <button
              className="primary-button"
              disabled={waterGlasses === 0}
              onClick={removeGlass}
            >
              - Remove
            </button>
          </div>

          <div
            className="wellness-tip"
            style={{ marginTop: "16px" }}
          >
            {hydrationMessage}
          </div>

          {waterGlasses > waterTarget && (
            <p>
              You've exceeded your daily target by{" "}
              {waterGlasses - waterTarget} glass(es). Well done!
            </p>
          )}
        </div>
      </section>

      {/* Meals and Nutrition */}
      <section className="panel" style={{ marginTop: "25px" }}>
        <div className="panel-heading">
          <h3>
            <Utensils size={20} style={{ marginRight: "8px" }} />
            Meals & Nutrition
          </h3>
          <Apple size={22} />
        </div>

        <p>
          Keep track of what you eat and explore balanced meal ideas.
        </p>

        <div style={{ margin: "18px 0" }}>
          <label>
            Select meal date
            <input
              type="date"
              value={mealDate}
              max={getLocalDate()}
              onChange={event => {
                setMealDate(event.target.value);
                setDraftMeals([]);
                setNutritionPlan(null);
                setMealMessage("");
                setMealError("");
              }}
            />
          </label>
        </div>

        {/* Daily Nutrition Totals */}
        <div className="stats-grid">
          {[
            {
              label: "Calories",
              value: totals.calories,
              unit: "kcal",
            },
            {
              label: "Protein",
              value: totals.protein_g,
              unit: "g",
            },
            {
              label: "Carbohydrates",
              value: totals.carbs_g,
              unit: "g",
            },
            {
              label: "Fat",
              value: totals.fat_g,
              unit: "g",
            },
            {
              label: "Fibre",
              value: totals.fiber_g,
              unit: "g",
            },
          ].map(item => (
            <div className="stat-card" key={item.label}>
              <small>{item.label}</small>
              <h2>{formatNumber(item.value)}</h2>
              <small>{item.unit}</small>
            </div>
          ))}
        </div>

        {/* Add Food */}
        <div style={{ marginTop: "25px" }}>
          <h3>Add food to your diary</h3>

          <label>
            Meal type
            <select
              value={mealType}
              onChange={event =>
                setMealType(event.target.value as MealType)
              }
            >
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
              <option value="snack">Snack</option>
            </select>
          </label>

          <label
            style={{ display: "block", marginTop: "12px" }}
          >
            Search food
            <div style={{ position: "relative" }}>
              <Search
                size={17}
                style={{
                  position: "absolute",
                  left: "12px",
                  top: "50%",
                  transform: "translateY(-50%)",
                }}
              />
              <input
                type="text"
                placeholder="Search roti, daal, rice, chicken..."
                value={searchFood}
                onChange={event => {
                  setSearchFood(event.target.value);
                  setSelectedFoodId("");
                }}
                style={{ paddingLeft: "38px" }}
              />
            </div>
          </label>

          <label
            style={{ display: "block", marginTop: "12px" }}
          >
            Choose food
            <select
              value={selectedFoodId}
              onChange={event =>
                setSelectedFoodId(event.target.value)
              }
            >
              <option value="">Select a food</option>
              {filteredFoods.map(food => (
                <option key={food.id} value={food.id}>
                  {food.name} — {food.serving}
                </option>
              ))}
            </select>
          </label>

          {selectedFood && (
            <div
              className="wellness-tip"
              style={{ marginTop: "12px" }}
            >
              Approximate nutrition per {selectedFood.serving}:{" "}
              {selectedFood.calories} kcal,{" "}
              {selectedFood.protein_g}g protein,{" "}
              {selectedFood.carbs_g}g carbohydrates.
            </div>
          )}

          <label
            style={{ display: "block", marginTop: "12px" }}
          >
            Quantity (number of servings)
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={quantity}
              onChange={event =>
                setQuantity(Number(event.target.value))
              }
            />
          </label>

          <div
            style={{
              display: "flex",
              gap: "10px",
              flexWrap: "wrap",
              marginTop: "15px",
            }}
          >
            <button
              className="primary-button"
              onClick={addSelectedFood}
              disabled={!selectedFood}
            >
              <Plus size={16} /> Add food
            </button>

            <button
              className="primary-button"
              onClick={() =>
                setShowCustomFood(value => !value)
              }
            >
              <Plus size={16} /> Custom food
            </button>
          </div>

          {/* Custom Food Form */}
          {showCustomFood && (
            <div
              className="wellness-tip"
              style={{ marginTop: "18px" }}
            >
              <h3>Add your own food</h3>
              <p>
                Enter nutrition values from a food label or a
                reliable source. These values will be used as
                your estimates.
              </p>

              <label>
                Food name
                <input
                  value={customName}
                  onChange={event =>
                    setCustomName(event.target.value)
                  }
                  placeholder="e.g. Homemade chicken biryani"
                />
              </label>

              <label>
                Serving size
                <input
                  value={customServing}
                  onChange={event =>
                    setCustomServing(event.target.value)
                  }
                  placeholder="e.g. 1 plate (250g)"
                />
              </label>

              {[
                {
                  label: "Calories (kcal)",
                  value: customCalories,
                  setter: setCustomCalories,
                },
                {
                  label: "Protein (g)",
                  value: customProtein,
                  setter: setCustomProtein,
                },
                {
                  label: "Carbohydrates (g)",
                  value: customCarbs,
                  setter: setCustomCarbs,
                },
                {
                  label: "Fat (g)",
                  value: customFat,
                  setter: setCustomFat,
                },
                {
                  label: "Fibre (g)",
                  value: customFiber,
                  setter: setCustomFiber,
                },
              ].map(({ label, value, setter }) => (
                <label
                  key={label}
                  style={{
                    display: "block",
                    marginTop: "8px",
                  }}
                >
                  {label}
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={value}
                    onChange={event =>
                      setter(event.target.value)
                    }
                  />
                </label>
              ))}

              <button
                className="primary-button"
                style={{ marginTop: "12px" }}
                onClick={addCustomFood}
              >
                Add custom food
              </button>
            </div>
          )}
        </div>

        {/* Meal Diary */}
        <div style={{ marginTop: "28px" }}>
          <h3>Today's meal diary</h3>

          {loadingMeals && (
            <p>Loading your saved meals...</p>
          )}

          {!loadingMeals && allMeals.length === 0 && (
            <p>
              No meals recorded for this date yet. Start by adding
              your first meal.
            </p>
          )}

          {(
            ["breakfast", "lunch", "dinner", "snack"] as MealType[]
          ).map(type => {
            const entries = groupedMeals(type);

            if (entries.length === 0) return null;

            return (
              <div
                key={type}
                style={{ marginTop: "18px" }}
              >
                <h4>{mealLabels[type]}</h4>

                {entries.map((entry, index) => {
                  const draftIndex = draftMeals.indexOf(entry);

                  return (
                    <div
                      className="wellness-item"
                      key={
                        entry.id ||
                        `${type}-${index}-${entry.food_name}`
                      }
                    >
                      <div className="wellness-icon water-icon">
                        <Utensils size={19} />
                      </div>

                      <div style={{ flex: 1 }}>
                        <strong>{entry.food_name}</strong>
                        <small>
                          {entry.quantity} × {entry.unit} ·{" "}
                          {formatNumber(entry.calories)} kcal
                        </small>
                        <small>
                          Protein {formatNumber(entry.protein_g)}g ·
                          Carbs {formatNumber(entry.carbs_g)}g ·
                          Fat {formatNumber(entry.fat_g)}g ·
                          Fibre {formatNumber(entry.fiber_g)}g
                        </small>
                      </div>

                      {draftIndex !== -1 && (
                        <button
                          className="primary-button"
                          onClick={() =>
                            removeDraftMeal(draftIndex)
                          }
                          title="Remove unsaved food"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Save Meals */}
        {draftMeals.length > 0 && (
          <button
            className="primary-button"
            style={{ marginTop: "20px" }}
            onClick={saveMeals}
            disabled={savingMeals}
          >
            <Save size={16} />
            {savingMeals ? "Saving..." : "Save meals"}
          </button>
        )}

        {mealMessage && (
          <div
            className="wellness-tip"
            style={{ marginTop: "16px" }}
          >
            {mealMessage}
          </div>
        )}

        {mealError && (
          <p
            style={{
              color: "#c0392b",
              marginTop: "12px",
            }}
          >
            {mealError}
          </p>
        )}

        {/* AI Nutrition Guide */}
        <div style={{ marginTop: "28px" }}>
          <h3>
            <Sparkles
              size={19}
              style={{ marginRight: "8px" }}
            />
            Your AI Nutrition Guide
          </h3>

          <p>
            Get personalized food and exercise guidance based on
            your saved health profile and recorded meals.
          </p>

          <button
            className="primary-button"
            onClick={generateNutritionPlan}
            disabled={
              generatingPlan ||
              loadingMeals ||
              draftMeals.length > 0
            }
          >
            <Sparkles size={16} />
            {generatingPlan
              ? "Preparing your guidance..."
              : "Generate my nutrition plan"}
          </button>

          {draftMeals.length > 0 && (
            <small
              style={{
                display: "block",
                marginTop: "8px",
              }}
            >
              Save your meal entries first to include them in
              your AI guidance.
            </small>
          )}

          {nutritionPlan && (
            <div style={{ marginTop: "20px" }}>
              {/* Health Profile Summary */}
              {nutritionPlan.health_summary && (
                <div
                  className="wellness-tip"
                  style={{ padding: "18px" }}
                >
                  <h4>💚 Health profile summary</h4>

                  <div
                    className="stats-grid"
                    style={{ marginTop: "12px" }}
                  >
                    <div className="stat-card">
                      <small>Age</small>
                      <h2>
                        {nutritionPlan.health_summary.age ??
                          "N/A"}
                      </h2>
                      <small>Years</small>
                    </div>

                    <div className="stat-card">
                      <small>BMI</small>
                      <h2>
                        {nutritionPlan.health_summary.bmi ??
                          "N/A"}
                      </h2>
                      <small>
                        {nutritionPlan.health_summary.bmi_category ||
                          "Not available"}
                      </small>
                    </div>
                  </div>

                  {nutritionPlan.health_summary.bmi_category && (
                    <p style={{ marginTop: "10px" }}>
                      BMI information:{" "}
                      {nutritionPlan.health_summary.bmi_category}
                    </p>
                  )}
                </div>
              )}

              {/* Nutrition Plan Sections */}
              {[
                {
                  heading: "Daily summary",
                  content: nutritionPlan.daily_summary,
                  icon: "📊",
                },
                {
                  heading: "Nutrition feedback",
                  content: nutritionPlan.nutrition_feedback,
                  icon: "🥗",
                },
                {
                  heading: "Suggested next meal",
                  content: nutritionPlan.suggested_next_meal,
                  icon: "🍽️",
                },
                {
                  heading: "Personalized diet plan",
                  content: nutritionPlan.diet_plan,
                  icon: "🥑",
                },
                {
                  heading: "Exercise plan",
                  content: nutritionPlan.exercise_plan,
                  icon: "🏃",
                },
                {
                  heading: "Encouragement",
                  content: nutritionPlan.encouragement,
                  icon: "✨",
                },
                {
                  heading: "Health notice",
                  content: nutritionPlan.health_notice,
                  icon: "💚",
                },
              ].map(item =>
                item.content ? (
                  <div
                    className="panel"
                    key={item.heading}
                    style={{
                      marginTop: "14px",
                      padding: "18px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        marginBottom: "12px",
                      }}
                    >
                      <span style={{ fontSize: "23px" }}>
                        {item.icon}
                      </span>

                      <h3 style={{ margin: 0 }}>
                        {item.heading}
                      </h3>
                    </div>

                    <NutritionContent content={item.content} />
                  </div>
                ) : null
              )}
            </div>
          )}
        </div>

        <small
          style={{
            display: "block",
            marginTop: "20px",
          }}
        >
          Nutrition values are approximate. A food diary is not
          a medical assessment, and one day's meals cannot
          establish a nutrient deficiency.
        </small>
      </section>

      {/* Existing Fitness Goals and Wellness Tip */}
      <section className="content-grid">
        <div className="panel">
          <div className="panel-heading">
            <h3>Fitness Goals</h3>
            <Target size={20} />
          </div>

          <p>Build healthy habits at your own pace.</p>

          <div className="wellness-item">
            <div className="wellness-icon walk-icon">
              <Footprints />
            </div>
            <div>
              <strong>Walking</strong>
              <small>
                Start with a comfortable daily walk.
              </small>
            </div>
          </div>

          <div className="wellness-item">
            <div className="wellness-icon sleep-icon">
              <Moon />
            </div>
            <div>
              <strong>Rest and recovery</strong>
              <small>
                Make time for consistent sleep.
              </small>
            </div>
          </div>

          <div className="wellness-item">
            <div className="wellness-icon water-icon">
              <TrendingUp />
            </div>
            <div>
              <strong>Consistency</strong>
              <small>
                Focus on gradual improvements.
              </small>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <h3>Daily Wellness Tip</h3>
            <Heart className="wellness-heart" />
          </div>

          <p>
            Begin with manageable goals. A short walk, balanced
            meals, adequate hydration and consistent sleep can
            support your wellbeing.
          </p>

          <div className="wellness-tip">
            Your progress matters more than perfection. Keep
            moving forward!
          </div>
        </div>
      </section>
    </div>
  );
}

export default WellnessPage;
