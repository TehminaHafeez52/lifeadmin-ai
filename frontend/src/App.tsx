
import { useHydration } from "./lib/hydration";
import { useWellness } from "./lib/wellness";
import CareerRoadmap from "./components/CareerRoadmap";
import WellnessPage from "./components/WellnessPage";
import { useState, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";

import {
  Sparkles,
  LayoutDashboard,
  MessageCircle,
  CheckSquare,
  CalendarDays,
  TrendingUp,
  Heart,
  UserRound,
  Plus,
  Send,
  Droplets,
  Footprints,
  Moon,
  AlertCircle,
  Leaf,
  Clock,
  Check,
  Pencil,
  Trash2,
  BellRing,
  X,
  ArrowUpRight,
  Coffee,
  CalendarClock,
} from "lucide-react";

import ProfilePage from "./components/ProfilePage";
import { supabase } from "./lib/supabase";
import "./App.css";

type Task = {
  id: string;
  title: string;
  category: string;
  time: string;
  date: string;
  priority: string;
  done: boolean;
};

type ReminderSchedule = {
  due_at: string;
  status: string;
  sent_at: string | null;
};

const today = new Date().toLocaleDateString("en-CA");

const navigation = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "AI Assistant", icon: MessageCircle },
  { label: "My Tasks", icon: CheckSquare },
  { label: "Calendar", icon: CalendarDays },
  { label: "Career Growth", icon: TrendingUp },
  { label: "Wellness", icon: Heart }
];

function App() {
  const [active, setActive] = useState("Overview");
  const [tasks, setTasks] = useState<Task[]>([]);
  

  const {
    waterGlasses: water,
    waterTarget,
    addGlass
  } = useHydration();

const {
  steps,
  sleepHours,
  sleepTarget,
  caloriesBurnt
} = useWellness();

  const [reminders, setReminders] = useState<Record<string, boolean>>({});
  const [reminderDates, setReminderDates] = useState<Record<string, string>>({});
  const [reminderTimes, setReminderTimes] = useState<Record<string, string>>({});
  const [reminderSchedules, setReminderSchedules] =
    useState<Record<string, ReminderSchedule>>({});
  const [reminderLoading, setReminderLoading] =
    useState<Record<string, boolean>>({});

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hello! ✨ I'm your LifeAdmin assistant. I've prepared your day. What would you like to focus on?"
    }
  ]);

  const [message, setMessage] = useState("");
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDate, setTaskDate] = useState(today);
  const [taskTime, setTaskTime] = useState("17:00");
  const [reminderMessage, setReminderMessage] = useState("");

  // Task editing state
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState(today);
  const [editTime, setEditTime] = useState("17:00");
  const [taskActionLoading, setTaskActionLoading] = useState(false);

  const [now, setNow] = useState(() => new Date());
  const [profileName, setProfileName] = useState("");

  // Daily nutrition tracker.
  const [dailyCalories, setDailyCalories] = useState(0);
  const [dailyCalorieLoading, setDailyCalorieLoading] = useState(true);
  const [dailyCalorieError, setDailyCalorieError] = useState("");
  const [dailyCalorieGoal] = useState(2000);

  const loadDailyCalories = useCallback(async () => {
    if (!supabase) {
      setDailyCalorieLoading(false);
      setDailyCalorieError("Supabase is not configured.");
      return;
    }

    try {
      setDailyCalorieLoading(true);
      setDailyCalorieError("");

      const { data: authData, error: authError } =
        await supabase.auth.getSession();

      const token = authData?.session?.access_token;

      if (authError || !token) {
        throw new Error("Please sign in again.");
      }

      const response = await fetch(
        `/api/meals?meal_date=${today}`,
        {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`
          }
        }
      );

      if (!response.ok) {
        throw new Error("Could not load today's meals.");
      }

      const data = await response.json();

      setDailyCalories(
        Number(data.nutrition_totals?.calories || 0)
      );
    } catch (error) {
      console.error("Dashboard calorie loading error:", error);

      setDailyCalorieError(
        error instanceof Error
          ? error.message
          : "Unable to load today's calorie intake."
      );
    } finally {
      setDailyCalorieLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active === "Overview") {
      loadDailyCalories();
    }
  }, [active, loadDailyCalories]);

  // Wellness progress calculations.
  const waterProgress = waterTarget > 0
    ? Math.min((water / waterTarget) * 100, 100)
    : 0;

  const sleepProgress = sleepTarget > 0
    ? Math.min((sleepHours / sleepTarget) * 100, 100)
    : 0;

  const calorieProgress = dailyCalorieGoal > 0
    ? Math.min((dailyCalories / dailyCalorieGoal) * 100, 100)
    : 0;

  // Google Calendar connection states.
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleMessage, setGoogleMessage] = useState(
    "Connect your Google account to sync your calendar."
  );

  // Update dashboard clock.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Load user's profile.
  useEffect(() => {
    let activeEffect = true;

    async function loadDashboardProfile() {
      if (!supabase) return;

      const { data: authData } = await supabase.auth.getUser();

      if (!authData.user) return;

      const { data } = await supabase
        .from("profiles")
        .select("full_name, profile_data")
        .eq("id", authData.user.id)
        .maybeSingle();

      if (!activeEffect || !data) return;

      const saved = data.profile_data as { full_name?: string } | null;

      setProfileName(data.full_name || saved?.full_name || "");
    }

    loadDashboardProfile();

    return () => {
      activeEffect = false;
    };
  }, []);

  // Check Google Calendar connection status.
  async function checkGoogleStatus() {
    if (!supabase) return;

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getSession();

      const session = authData?.session;

      if (authError || !session?.access_token) {
        setGoogleConnected(false);
        setGoogleMessage("Please sign in to check your Google Calendar connection.");
        return;
      }

      const response = await fetch("/api/google/status", {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.access_token}`
        }
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const data = await response.json();

      setGoogleConnected(Boolean(data.connected));

      setGoogleMessage(
        data.connected
          ? "Your Google Calendar is connected successfully."
          : "Your Google account is not connected yet."
      );
    } catch (error) {
      console.error("Google Calendar status error:", error);

      setGoogleMessage(
        "Unable to check Google Calendar connection. Please try again."
      );
    }
  }

  useEffect(() => {
    checkGoogleStatus();

    function handleFocus() {
      checkGoogleStatus();
    }

    window.addEventListener("focus", handleFocus);

    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  // Connect Google Calendar.
  async function connectGoogleCalendar() {
    if (!supabase) {
      setGoogleMessage("Supabase is not configured.");
      return;
    }

    setGoogleLoading(true);
    setGoogleMessage("Preparing Google Calendar connection...");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getSession();

      const session = authData?.session;

      if (authError || !session?.access_token) {
        throw new Error("Please sign in to LifeAdmin AI first.");
      }

      const response = await fetch("/api/google/connect", {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.access_token}`
        }
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const data = await response.json();

      if (!data.authorization_url) {
        throw new Error("Google authorization URL was not returned.");
      }

      setGoogleMessage("Redirecting to Google for authorization...");
      window.location.assign(data.authorization_url);

    } catch (error) {
      console.error("Google Calendar connection error:", error);

      setGoogleMessage(
        error instanceof Error
          ? error.message
          : "Could not connect Google Calendar."
      );

      setGoogleLoading(false);
    }
  }

  // Convert UTC reminder date into local date and time.
  function localDateTime(isoValue: string) {
    const date = new Date(isoValue);

    const dateString = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");

    const timeString = [
      String(date.getHours()).padStart(2, "0"),
      String(date.getMinutes()).padStart(2, "0")
    ].join(":");

    return { dateString, timeString };
  }

  // Load saved email reminders.
  async function loadReminders() {
    if (!supabase) return;

    const { data: authData } = await supabase.auth.getSession();
    const session = authData?.session;

    if (!session?.access_token) return;

    try {
      const response = await fetch("/api/reminders", {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.access_token}`
        }
      });

      if (!response.ok) {
        console.error(
          "Could not load reminders:",
          await response.text()
        );
        return;
      }

      const data = await response.json();

      const records = Array.isArray(data)
        ? data
        : data.reminders || [];

      const schedules: Record<string, ReminderSchedule> = {};
      const activeReminders: Record<string, boolean> = {};
      const dates: Record<string, string> = {};
      const times: Record<string, string> = {};

      records.forEach((item: any) => {
        schedules[item.task_id] = {
          due_at: item.due_at,
          status: item.status,
          sent_at: item.sent_at || null
        };

        activeReminders[item.task_id] =
          item.status === "pending" && !item.sent_at;

        if (item.due_at) {
          const local = localDateTime(item.due_at);

          dates[item.task_id] = local.dateString;
          times[item.task_id] = local.timeString;
        }
      });

      setReminderSchedules(schedules);
      setReminders(activeReminders);
      setReminderDates(dates);
      setReminderTimes(times);
    } catch (error) {
      console.error("Reminder loading error:", error);
    }
  }

  // Load saved tasks and reminders.
  useEffect(() => {
    let activeEffect = true;

    async function loadTasks() {
      if (!supabase) return;

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) return;

      const { data, error } = await supabase
        .from("tasks")
        .select("id, title, category, due_date, priority, status")
        .eq("user_id", authData.user.id)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Could not load saved tasks:", error);
        return;
      }

      if (!activeEffect || !data) return;

      const savedTasks: Task[] = data.map(row => {
        const dueDate = row.due_date
          ? new Date(row.due_date)
          : null;

        return {
          id: row.id,
          title: row.title,
          category: row.category || "Personal",
          date: dueDate
            ? [
                dueDate.getFullYear(),
                String(dueDate.getMonth() + 1).padStart(2, "0"),
                String(dueDate.getDate()).padStart(2, "0")
              ].join("-")
            : today,
          time: dueDate
            ? dueDate.toTimeString().slice(0, 5)
            : "—",
          priority: row.priority
            ? row.priority.charAt(0).toUpperCase() +
              row.priority.slice(1).toLowerCase()
            : "Medium",
          done: ["completed", "done"].includes(
            String(row.status).toLowerCase()
          )
        };
      });

      if (activeEffect) {
        setTasks(savedTasks);
        await loadReminders();
      }
    }

    loadTasks();

    return () => {
      activeEffect = false;
    };
  }, []);

  const completed = tasks.filter(task => task.done).length;
  const remaining = tasks.length - completed;
  const todaysTasks = tasks.filter(task => task.date === today);

const todayPending = todaysTasks.filter(task => !task.done);
const todayDone = todaysTasks.filter(task => task.done);

const categoryOrder = [
  "Health",
  "Personal",
  "Work",
  "Career",
  "Finance",
  "Education",
  "Other"
];

const categories = Array.from(
  new Set(todaysTasks.map(task => task.category?.trim() || "Other"))
).sort((a, b) => {
  const indexA = categoryOrder.findIndex(
    item => item.toLowerCase() === a.toLowerCase()
  );
  const indexB = categoryOrder.findIndex(
    item => item.toLowerCase() === b.toLowerCase()
  );

  return (indexA === -1 ? categoryOrder.length : indexA) -
         (indexB === -1 ? categoryOrder.length : indexB);
});

  const hour = now.getHours();

  const greeting =
    hour >= 5 && hour < 12 ? "Good morning" :
    hour >= 12 && hour < 17 ? "Good afternoon" :
    hour >= 17 && hour < 21 ? "Good evening" : "Good night";

  const greetingEmoji =
    hour >= 5 && hour < 12 ? "☀️" :
    hour >= 12 && hour < 17 ? "🌤️" :
    hour >= 17 && hour < 21 ? "🌆" : "🌙";

  const firstName =
    profileName.trim().split(/\s+/)[0] || "there";

  const initials = profileName.trim()
    ? profileName.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part[0])
        .join("")
        .toUpperCase()
    : "U";

  // Schedule or update email reminder.
  async function toggleReminder(task: Task) {
    if (task.done) return;

    if (!supabase) {
      setReminderMessage("Supabase is not configured.");
      return;
    }

    const reminderDate = reminderDates[task.id] || today;
    const reminderTime = reminderTimes[task.id] || "09:00";

    const selectedDateTime = new Date(
      `${reminderDate}T${reminderTime}:00`
    );

    if (Number.isNaN(selectedDateTime.getTime())) {
      setReminderMessage(
        "Please select a valid reminder date and time."
      );
      return;
    }

    if (selectedDateTime <= new Date()) {
      setReminderMessage(
        "Please choose a future reminder date and time."
      );
      return;
    }

    setReminderLoading(prev => ({
      ...prev,
      [task.id]: true
    }));

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getSession();

      const session = authData?.session;

      if (authError || !session?.access_token) {
        throw new Error("Please sign in again.");
      }

      const response = await fetch(
        `/api/reminders/${task.id}/schedule`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            reminder_at: selectedDateTime.toISOString()
          })
        }
      );

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const schedule = await response.json();

      setReminderSchedules(prev => ({
        ...prev,
        [task.id]: {
          due_at: schedule.due_at ||
            selectedDateTime.toISOString(),
          status: "pending",
          sent_at: null
        }
      }));

      setReminders(prev => ({
        ...prev,
        [task.id]: true
      }));

      setReminderMessage(
        `Email reminder set for "${task.title}".`
      );
    } catch (error) {
      console.error("Email reminder error:", error);

      setReminderMessage(
        error instanceof Error
          ? error.message
          : "Could not set reminder."
      );
    } finally {
      setReminderLoading(prev => ({
        ...prev,
        [task.id]: false
      }));
    }
  }

  // Cancel existing email reminder.
  async function cancelReminder(task: Task) {
    if (!supabase) return;

    setReminderLoading(prev => ({
      ...prev,
      [task.id]: true
    }));

    try {
      const { data: authData } =
        await supabase.auth.getSession();

      const session = authData?.session;

      if (!session?.access_token) {
        throw new Error("Please sign in again.");
      }

      const response = await fetch(
        `/api/reminders/${task.id}/cancel`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${session.access_token}`
          }
        }
      );

      if (!response.ok) {
        throw new Error(await response.text());
      }

      setReminders(prev => ({
        ...prev,
        [task.id]: false
      }));

      setReminderSchedules(prev => ({
        ...prev,
        [task.id]: {
          ...(prev[task.id] || {
            due_at: "",
            status: "cancelled",
            sent_at: null
          }),
          status: "cancelled"
        }
      }));

      setReminderMessage(
        `Email reminder cancelled for "${task.title}".`
      );
    } catch (error) {
      console.error("Reminder cancellation error:", error);

      setReminderMessage(
        error instanceof Error
          ? error.message
          : "Could not cancel reminder."
      );
    } finally {
      setReminderLoading(prev => ({
        ...prev,
        [task.id]: false
      }));
    }
  }

  // Send message to AI assistant.
  async function sendMessage() {
    if (!message.trim()) return;

    const userMessage = message.trim();

    setMessages(prev => [
      ...prev,
      { role: "user", text: userMessage }
    ]);

    setMessage("");

    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          message: userMessage,
          existing_tasks: tasks
        })
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const data = await response.json();

      const generatedTasks: Task[] = Array.isArray(data.tasks)
        ? data.tasks.map((task: any) => ({
            id: crypto.randomUUID(),
            title: task.title || "Untitled task",
            category: task.category || "Other",
            date: task.due_date || today,
            time: task.time || "—",
            priority: task.priority
              ? task.priority.charAt(0).toUpperCase() +
                task.priority.slice(1).toLowerCase()
              : "Medium",
            done: false
          }))
        : [];

      if (generatedTasks.length > 0) {
        setTasks(prev => [...prev, ...generatedTasks]);
      }

      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          text: data.assistant_message ||
            (generatedTasks.length > 0
              ? "Your new tasks have been added to your dashboard. ✨"
              : "I couldn't find any tasks to add. Please try again.")
        }
      ]);
    } catch (error) {
      console.error("AI connection error:", error);

      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          text: "Sorry, I couldn't connect to the AI service. Please try again."
        }
      ]);
    }
  }

  // Add task without automatically scheduling a reminder.
  async function addTask() {
    if (!taskTitle.trim() || !taskDate || !taskTime) return;

    if (!supabase) {
      setReminderMessage("Supabase is not configured.");
      return;
    }

    const { data: authData, error: authError } =
      await supabase.auth.getSession();

    const session = authData?.session;

    if (authError || !session?.access_token) {
      setReminderMessage(
        "Please sign in again before saving tasks."
      );
      return;
    }

    const dueDate = new Date(
      `${taskDate}T${taskTime}:00`
    );

    if (
      Number.isNaN(dueDate.getTime()) ||
      dueDate <= new Date()
    ) {
      setReminderMessage(
        "Please choose a valid future task deadline."
      );
      return;
    }

    const { data, error } = await supabase
      .from("tasks")
      .insert({
        user_id: session.user.id,
        title: taskTitle.trim(),
        category: "Personal",
        due_date: dueDate.toISOString(),
        priority: "medium",
        status: "pending"
      })
      .select("id, title, category, due_date, priority, status")
      .single();

    if (error || !data) {
      console.error("Task save failed:", error);

      setReminderMessage(
        `Could not save task: ${error?.message || "Unknown error"}`
      );
      return;
    }

    const newTask: Task = {
      id: data.id,
      title: data.title,
      category: data.category || "Personal",
      date: taskDate,
      time: taskTime,
      priority: "Medium",
      done: false
    };

    setTasks(prev => [newTask, ...prev]);

    setTaskTitle("");
    setShowTaskForm(false);

    setReminderMessage(
      "Task saved successfully. You can now set an email reminder."
    );
  }
  // Start editing an existing task.
  function startEditingTask(task: Task) {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditDate(task.date);
    setEditTime(task.time);
  }

  // Cancel task editing.
  function cancelEditingTask() {
    setEditingTaskId(null);
    setEditTitle("");
    setEditDate(today);
    setEditTime("17:00");
  }

  // Save edited task to Supabase.
  async function saveEditedTask(id: string) {
    if (!editTitle.trim() || !editDate || !editTime) {
      setReminderMessage("Please complete all task details.");
      return;
    }

    if (!supabase) {
      setReminderMessage("Supabase is not configured.");
      return;
    }

    const dueDate = new Date(`${editDate}T${editTime}:00`);

    if (Number.isNaN(dueDate.getTime()) || dueDate <= new Date()) {
      setReminderMessage("Please choose a valid future deadline.");
      return;
    }

    setTaskActionLoading(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getSession();

      const session = authData?.session;

      if (authError || !session?.access_token) {
        throw new Error("Please sign in again.");
      }

      const { error } = await supabase
        .from("tasks")
        .update({
          title: editTitle.trim(),
          due_date: dueDate.toISOString()
        })
        .eq("id", id)
        .eq("user_id", session.user.id);

      if (error) throw error;

      setTasks(prev =>
        prev.map(task =>
          task.id === id
            ? {
                ...task,
                title: editTitle.trim(),
                date: editDate,
                time: editTime
              }
            : task
        )
      );

      cancelEditingTask();

      setReminderMessage("Your task has been updated successfully.");
    } catch (error) {
      console.error("Task update failed:", error);
      setReminderMessage(
        error instanceof Error ? error.message : "Could not update task."
      );
    } finally {
      setTaskActionLoading(false);
    }
  }

  // Delete task after confirmation.
  async function deleteTask(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to permanently delete this task?"
    );

    if (!confirmed) return;

    if (!supabase) {
      setReminderMessage("Supabase is not configured.");
      return;
    }

    setTaskActionLoading(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getSession();

      const session = authData?.session;

      if (authError || !session?.access_token) {
        throw new Error("Please sign in again.");
      }

      // Cancel an active email reminder before deleting the task.
      if (reminders[id]) {
        const response = await fetch(`/api/reminders/${id}/cancel`, {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${session.access_token}`
          }
        });

        if (!response.ok) {
          throw new Error("Could not cancel the task reminder. Task was not deleted.");
        }
      }

      const { error } = await supabase
        .from("tasks")
        .delete()
        .eq("id", id)
        .eq("user_id", session.user.id);

      if (error) throw error;

      setTasks(prev => prev.filter(task => task.id !== id));

      setReminders(prev => {
        const updated = { ...prev };
        delete updated[id];
        return updated;
      });

      setReminderDates(prev => {
        const updated = { ...prev };
        delete updated[id];
        return updated;
      });

      setReminderTimes(prev => {
        const updated = { ...prev };
        delete updated[id];
        return updated;
      });

      setReminderSchedules(prev => {
        const updated = { ...prev };
        delete updated[id];
        return updated;
      });

      if (editingTaskId === id) {
        cancelEditingTask();
      }

      setReminderMessage("Task deleted successfully.");
    } catch (error) {
      console.error("Task deletion failed:", error);
      setReminderMessage(
        error instanceof Error ? error.message : "Could not delete task."
      );
    } finally {
      setTaskActionLoading(false);
    }
  }
  // Complete or reopen task.
  async function toggleTask(id: string) {
    if (!supabase) {
      setReminderMessage("Supabase is not configured.");
      return;
    }

    const task = tasks.find(item => item.id === id);

    if (!task) return;

    const { data: authData, error: authError } =
      await supabase.auth.getSession();

    const session = authData?.session;

    if (authError || !session?.access_token) {
      setReminderMessage("Please sign in again.");
      return;
    }

    const newDone = !task.done;

    const { error } = await supabase
      .from("tasks")
      .update({
        status: newDone ? "completed" : "pending"
      })
      .eq("id", id)
      .eq("user_id", session.user.id);

    if (error) {
      console.error("Task status update failed:", error);

      setReminderMessage(
        `Could not update task: ${error.message}`
      );
      return;
    }

    setTasks(prev =>
      prev.map(item =>
        item.id === id
          ? { ...item, done: newDone }
          : item
      )
    );

    if (newDone) {
      try {
        const response = await fetch(
          `/api/reminders/${id}/cancel`,
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${session.access_token}`
            }
          }
        );

        if (!response.ok) {
          throw new Error(await response.text());
        }

        setReminders(prev => ({
          ...prev,
          [id]: false
        }));

        setReminderSchedules(prev => ({
          ...prev,
          [id]: {
            ...(prev[id] || {
              due_at: "",
              status: "cancelled",
              sent_at: null
            }),
            status: "cancelled"
          }
        }));

        setReminderMessage(
          "Task completed and reminder cancelled."
        );
      } catch (error) {
        console.error("Reminder cancellation failed:", error);

        setReminderMessage(
          "Task completed, but its email reminder could not be cancelled."
        );
      }
    } else {
      setReminderMessage(
        "Task marked pending. Set a new email reminder if needed."
      );
    }
  }

  // Display task priority icon.
  function priorityIcon(priority: string) {
    const value = priority.toLowerCase();

    if (value === "high") return <AlertCircle size={13} />;
    if (value === "low") return <Leaf size={13} />;

    return <Clock size={13} />;
  }

  // Render individual task and reminder controls.
  
  // Render individual task and reminder controls.
  function renderTask(task: Task) {
    const isOverdue = !task.done && task.date < today;

    return (
      <div
        className={`task-row ${
          task.done
            ? "task-done"
            : isOverdue
              ? "task-overdue"
              : "task-pending"
        }`}
        key={task.id}
      >
        <button
          className={`task-check ${task.done ? "checked" : ""}`}
          onClick={() => toggleTask(task.id)}
          aria-label={task.done ? "Mark task incomplete" : "Complete task"}
        >
          {task.done && <Check size={13} />}
        </button>

        <div className="task-info">
          {editingTaskId === task.id ? (
            <div className="task-edit-form">
              <input
                type="text"
                value={editTitle}
                onChange={event => setEditTitle(event.target.value)}
                placeholder="Task title"
              />

              <div className="task-edit-fields">
                <input
                  type="date"
                  value={editDate}
                  min={today}
                  onChange={event => setEditDate(event.target.value)}
                />

                <input
                  type="time"
                  value={editTime}
                  onChange={event => setEditTime(event.target.value)}
                />
              </div>

              <div className="task-edit-actions">
                <button
                  className="task-save-button"
                  onClick={() => saveEditedTask(task.id)}
                  disabled={taskActionLoading}
                >
                  <Check size={14} />
                  {taskActionLoading ? "Saving..." : "Save changes"}
                </button>

                <button
                  className="task-cancel-button"
                  onClick={cancelEditingTask}
                  disabled={taskActionLoading}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <strong>{task.title}</strong>

              <div className="task-details">
                <span>
                  <CalendarDays size={12} /> {task.date}
                </span>

                <span>
                  <Clock size={12} /> {task.time}
                </span>

                <span className="task-category">
                  {task.category}
                </span>
              </div>
            </>
          )}

          {task.done && (
            <span className="task-status-badge done-badge">
              <Check size={12} /> DONE
            </span>
          )}

          {isOverdue && (
            <span className="task-status-badge overdue-badge">
              OVERDUE
            </span>
          )}

          {!task.done && !isOverdue && (
            <span className="task-status-badge pending-badge">
  PENDING
</span>
          )}
        </div>

        <span className={`priority ${task.priority.toLowerCase()}`}>
          <span className="priority-icon">
            {priorityIcon(task.priority)}
          </span>
          {task.priority}
        </span>

        <div className="task-management-actions">
          <button
            className="task-edit-button"
            onClick={() => startEditingTask(task)}
            disabled={task.done || taskActionLoading}
            title="Edit task"
          >
            <Pencil size={14} />
            Edit
          </button>

          <button
            className="task-delete-button"
            onClick={() => deleteTask(task.id)}
            disabled={taskActionLoading}
            title="Delete task"
          >
            <Trash2 size={14} />
            Delete
          </button>
        </div>

        <div className="task-reminder-controls">
          <div className="reminder-inputs">
            <label>
              Email reminder date
              <input
                type="date"
                min={today}
                value={reminderDates[task.id] || today}
                onChange={event =>
                  setReminderDates(prev => ({
                    ...prev,
                    [task.id]: event.target.value
                  }))
                }
                disabled={task.done || reminderLoading[task.id]}
              />
            </label>

            <label>
              Reminder time
              <input
                type="time"
                value={reminderTimes[task.id] || "09:00"}
                onChange={event =>
                  setReminderTimes(prev => ({
                    ...prev,
                    [task.id]: event.target.value
                  }))
                }
                disabled={task.done || reminderLoading[task.id]}
              />
            </label>
          </div>

          <div className="reminder-actions">
            <button
              className="reminder-button"
              onClick={() => toggleReminder(task)}
              disabled={task.done || reminderLoading[task.id]}
            >
              <BellRing size={14} />
              <span>
                {reminderLoading[task.id]
                  ? "Please wait..."
                  : reminders[task.id]
                    ? "Update reminder"
                    : "Set email reminder"}
              </span>
            </button>

            {reminders[task.id] && (
              <button
                className="reminder-cancel-button"
                onClick={() => cancelReminder(task)}
                disabled={reminderLoading[task.id]}
              >
                Cancel
              </button>
            )}

            {reminderSchedules[task.id]?.sent_at && (
              <span className="reminder-sent-label">
                Email sent
              </span>
            )}

            {reminderSchedules[task.id]?.status === "cancelled" && (
              <span className="reminder-sent-label">
                Reminder cancelled
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand" onClick={() => setActive("Overview")}>
          <div className="brand-icon">
            <Sparkles size={22} />
          </div>

          <div>
            <h2>LifeAdmin<span> AI</span></h2>
            <small>Your life, beautifully organized</small>
          </div>

          <button
            className="mobile-close"
            onClick={() => setActive("Overview")}
          >
            <X size={18} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav>
          {navigation.map(item => (
            <button
              key={item.label}
              className={`nav-item ${
                active === item.label ? "active" : ""
              }`}
              onClick={() => setActive(item.label)}
            >
              <item.icon size={18} />
              <span>{item.label}</span>

              {item.label === "AI Assistant" && (
                <span className="nav-dot" />
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <Sparkles size={19} />
            <strong>Your next chapter starts here.</strong>
            <p>Small steps. Meaningful progress.</p>
          </div>

          <button
            className="profile-button"
            onClick={() => setActive("My Profile")}
          >
            <div className="avatar">{initials}</div>

            <div className="profile-text">
              <strong>{profileName || "Your Profile"}</strong>
              <small>Personal workspace</small>
            </div>

            <UserRound size={17} />
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            <strong>{active}</strong>
          </div>

          <div className="top-actions">
            

            

  <button
  className="top-avatar"
  onClick={() => setActive("My Profile")}
  title="View My Profile"
  aria-label="View My Profile"
>
  {initials}
</button>
          </div>
        </header>

        <div className="page-content">
          {active === "Overview" && (
            <>
              <section className="welcome-section">
                <div>
                  <div className="eyebrow">
                    <Sparkles size={13} />
                    YOUR PERSONAL LIFE ASSISTANT
                  </div>

                  <h1>
                    {greeting}, <span>{firstName}!</span> {greetingEmoji}
                  </h1>

                  <p>
                    Let's make today meaningful. Here's your personal overview.
                  </p>
                </div>

                <div className="date-pill">
                  <CalendarDays size={15} />

                  {now.toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric"
                  })}

                  <Clock size={14} />

                  {now.toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit"
                  })}
                </div>
              </section>

              <section className="hero-card">
                <div className="hero-content">
                  <div className="hero-label">
                    <Sparkles size={14} /> YOUR DAILY BRIEFING
                  </div>

                  <h2>
                    A little progress<br />goes a long way.
                  </h2>

                  <p>
                    You have {remaining} tasks waiting. Let's take them one step at a time.
                  </p>

                  <button
                    className="hero-button"
                    onClick={() => setActive("AI Assistant")}
                  >
                    Talk to your assistant <ArrowUpRight size={16} />
                  </button>
                </div>

                <div className="hero-art">
                  <div className="orb orb-one" />
                  <div className="orb orb-two" />
                  <div className="sparkle-icon">
                    <Sparkles size={42} />
                  </div>
                  <div className="floating-note">
                    Your day, your pace ✨
                  </div>
                </div>
              </section>

<section className="dashboard-main-grid">

  {/* Today's Priorities */}
  <section className="content-grid">
    <div className="panel tasks-panel">
      <div className="panel-heading">
        <div>
          <h3>Today's priorities</h3>
          <p>Your tasks, all in one place.</p>
        </div>

        <button
          className="add-button"
          onClick={() => setShowTaskForm(!showTaskForm)}
        >
          <Plus size={16} /> Add task
        </button>
      </div>

      {showTaskForm && (
        <div className="task-form">
          <input
            value={taskTitle}
            onChange={event => setTaskTitle(event.target.value)}
            placeholder="What needs to be done?"
          />

          <div className="form-row">
            <label>
              Deadline date
              <input
                type="date"
                value={taskDate}
                onChange={event => setTaskDate(event.target.value)}
              />
            </label>

            <label>
              Deadline time
              <input
                type="time"
                value={taskTime}
                onChange={event => setTaskTime(event.target.value)}
              />
            </label>
          </div>

          <button className="primary-button" onClick={addTask}>
            Save task
          </button>
        </div>
      )}

      {reminderMessage && (
        <div className="reminder-message">
          <BellRing size={14} />
          <span>{reminderMessage}</span>
          <button
            onClick={() => setReminderMessage("")}
            aria-label="Dismiss message"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="today-task-dashboard">
        <div className="today-task-summary">
          <div className="today-summary-card pending-summary">
            <span>Pending</span>
            <strong>{todayPending.length}</strong>
          </div>

          <div className="today-summary-card completed-summary">
            <span>Completed</span>
            <strong>{todayDone.length}</strong>
          </div>

          <div className="today-summary-card total-summary">
            <span>Total today</span>
            <strong>{todaysTasks.length}</strong>
          </div>
        </div>

        {categories.length === 0 ? (
          <div className="empty-today-tasks">
            <span>✨</span>
            <strong>Your day is a fresh canvas!</strong>
            <p>No tasks scheduled for today. Add a task to get started.</p>
          </div>
        ) : (
          categories.map(category => {
            const categoryTasks = todaysTasks.filter(
              task =>
                (task.category?.trim() || "Other").toLowerCase() ===
                category.toLowerCase()
            );

            const pendingCount = categoryTasks.filter(
              task => !task.done
            ).length;

            const doneCount = categoryTasks.filter(
              task => task.done
            ).length;

            return (
              <div className="today-task-group" key={category}>
                <div className="today-task-group-heading">
                  <h3>{category}</h3>
                  <span>
                    {pendingCount} pending · {doneCount} done
                  </span>
                </div>

                <div className="task-list">
                  {categoryTasks.map(renderTask)}
                </div>
              </div>
            );
          })
        )}
      </div>

      <button
        className="view-all"
        onClick={() => setActive("My Tasks")}
      >
        View all tasks <ArrowUpRight size={14} />
      </button>
    </div>
  </section>

  {/* Right-side dashboard cards */}
  <div className="dashboard-side-column">

    {/* Today's Wellness */}
    <div className="stat-card wellness-stat-card">
      <div className="stat-top">
        <span>Today's Wellness</span>
        <Heart size={18} />
      </div>

      <h2>Stay healthy</h2>

      <small className="wellness-subtitle">
        Your daily health at a glance.
      </small>

      <div className="today-wellness-grid">

        {/* Hydration */}
        <div className="today-wellness-item water">
          <div className="today-wellness-label">
            <span>Hydration</span>
            <Droplets size={17} />
          </div>

          <strong className="today-wellness-value">
            {water} / {waterTarget}
            <small> glasses</small>
          </strong>

          <div className="progress-track">
            <div style={{ width: `${waterProgress}%` }} />
          </div>

          <button
            className="wellness-quick-add"
            onClick={addGlass}
            aria-label="Add a glass of water"
            title="Add a glass of water"
          >
            <Plus size={14} /> Add water
          </button>
        </div>

        {/* Sleep */}
        <div className="today-wellness-item sleep">
          <div className="today-wellness-label">
            <span>Sleep</span>
            <Moon size={17} />
          </div>

          <strong className="today-wellness-value">
            {sleepHours}
            <small> / {sleepTarget} hrs</small>
          </strong>

          <div className="progress-track">
            <div style={{ width: `${sleepProgress}%` }} />
          </div>
        </div>

        {/* Calories consumed */}
        <div className="today-wellness-item consumed">
          <div className="today-wellness-label">
            <span>Calories consumed</span>
            <Coffee size={17} />
          </div>

          <strong className="today-wellness-value">
            {dailyCalorieLoading
              ? "..."
              : dailyCalorieError
                ? "N/A"
                : dailyCalories.toLocaleString()}
            <small> kcal</small>
          </strong>

          <div className="progress-track">
            <div style={{ width: `${calorieProgress}%` }} />
          </div>

          <small className="today-wellness-note">
            Daily goal: {dailyCalorieGoal.toLocaleString()} kcal
          </small>
        </div>

        {/* Calories burnt */}
        <div className="today-wellness-item burnt">
          <div className="today-wellness-label">
            <span>Calories burnt</span>
            <Footprints size={17} />
          </div>

          <strong className="today-wellness-value">
            {Math.round(caloriesBurnt).toLocaleString()}
            <small> kcal</small>
          </strong>

          <small className="today-wellness-note">
            {steps.toLocaleString()} steps recorded
          </small>
        </div>

      </div>
<div>
      {dailyCalorieError && (
        <small className="wellness-error">
          {dailyCalorieError}
        </small>
      )}

      <div className="today-wellness-footer">
        <span>Small habits, better health ✨</span>
        <button onClick={() => setActive("Wellness")}>
          Explore Wellness <ArrowUpRight size={13} />
        </button>
      </div>
    </div>

    {/* Career Growth */}
    <div className="stat-card career-stat-card">
      <div className="stat-top">
        <span>Career growth</span>
        <TrendingUp size={18} />
      </div>

      <h2>Keep growing</h2>
      <small>Your learning journey awaits</small>

      <button
        className="text-action"
        onClick={() => setActive("Career Growth")}
      >
        Explore roadmap <ArrowUpRight size={13} />
      </button>
    </div>

</div>
</div>
</section>
              <section className="assistant-strip">
                <div className="assistant-icon">
                  <Sparkles size={21} />
                </div>

                <div className="assistant-copy">
                  <strong>Need a hand? I'm right here.</strong>
                  <p>
                    Tell me what's on your mind, and we'll figure it out together.
                  </p>
                </div>

                <button onClick={() => setActive("AI Assistant")}>
                  Chat with LifeAdmin <ArrowUpRight size={15} />
                </button>
              </section>

              {/* Google Calendar integration */}
              <section className="panel integration-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Your connected services</h3>
                    <p>Connect your tools to bring your day together.</p>
                  </div>

                  <CalendarClock
                    size={20}
                    className="integration-heading-icon"
                  />
                </div>

                <div className="integration-list">
                  <div className="integration-row">
                    <div className="integration-icon">
                      <CalendarDays />
                    </div>

                    <div className="integration-copy">
                      <strong>Google Calendar</strong>

                      <small>
                        {googleConnected
                          ? "Your Google account is connected."
                          : "Connect your Google account to manage your calendar."}
                      </small>
                    </div>

                    <span className="connection-status">
                      {googleConnected
                        ? "Connected"
                        : "Not connected"}
                    </span>
                  </div>
                </div>

                <div className="integration-actions">
                  <button
                    className="primary-button"
                    onClick={connectGoogleCalendar}
                    disabled={googleLoading || googleConnected}
                  >
                    <CalendarDays size={16} />

                    {googleLoading
                      ? "Connecting..."
                      : googleConnected
                        ? "Google Calendar connected"
                        : "Connect Google Calendar"}
                  </button>

                  <button
                    className="text-action"
                    onClick={checkGoogleStatus}
                    disabled={googleLoading}
                  >
                    Refresh status
                  </button>
                </div>

                <p className="integration-note">
                  {googleMessage}
                </p>

                <p className="integration-note">
                  Your existing email reminders continue to work independently.
                </p>
              </section>
            </>
          )}

          {active === "AI Assistant" && (
            <section className="panel chat-panel">
              <div className="panel-heading">
                <div>
                  <h3>Your personal assistant</h3>
                  <p>A friendly space to organize your thoughts.</p>
                </div>

                <Sparkles />
              </div>

              <div className="chat-messages">
                {messages.map((item, index) => (
                  <div
                    key={index}
                    className={`chat-message ${item.role}`}
                  >
                    {item.role === "assistant" ? (
                      <ReactMarkdown>{item.text}</ReactMarkdown>
                    ) : (
                      item.text
                    )}
                  </div>
                ))}
              </div>

              <div className="chat-input">
                <input
                  value={message}
                  onChange={event => setMessage(event.target.value)}
                  onKeyDown={event =>
                    event.key === "Enter" && sendMessage()
                  }
                  placeholder="Tell me what's on your mind..."
                />

                <button
                  onClick={sendMessage}
                  aria-label="Send message"
                >
                  <Send size={17} />
                </button>
              </div>
            </section>
          )}

          {active === "My Profile" && <ProfilePage />}

          {active === "My Tasks" && (
            <section className="panel all-tasks-panel">
              <h3>All your tasks</h3>
              <p>
                Your task list with date, time, priority and reminders.
              </p>

              <div className="task-list">
                {tasks.map(renderTask)}
              </div>
            </section>
          )}

          {active === "Wellness" && <WellnessPage />}

          {active === "Career Growth" && <CareerRoadmap />}

          <footer>
            Made with care <span>♥</span> · LifeAdmin AI
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;
