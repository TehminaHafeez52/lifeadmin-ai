import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./ProfileWizard.css";

interface ProfileWizardProps {
  userId: string;
  onComplete: () => void;
}

interface ProfileData {
  full_name: string;
  location: string;
  date_of_birth: string;
  education: string;
  field_of_study: string;
  qualifications: string;
  current_role: string;
  organization: string;
  experience: string;
  career_goals: string;
  skills: string;
  interests: string;
  certifications: string;
  learning_preferences: string;
  personal_goals: string;
  daily_routine: string;
  hobbies: string;
  wellness_goals: string;
}

const emptyProfile: ProfileData = {
  full_name: "",
  location: "",
  date_of_birth: "",
  education: "",
  field_of_study: "",
  qualifications: "",
  current_role: "",
  organization: "",
  experience: "",
  career_goals: "",
  skills: "",
  interests: "",
  certifications: "",
  learning_preferences: "",
  personal_goals: "",
  daily_routine: "",
  hobbies: "",
  wellness_goals: "",
};

const sections = [
  {
    title: "About you",
    description: "Let's start with a few basic details.",
    fields: [
      { name: "full_name", label: "Your name", placeholder: "Enter your full name" },
      { name: "location", label: "City or country", placeholder: "Where are you based?" },
      { name: "date_of_birth", label: "Date of birth (optional)", placeholder: "", type: "date" },
    ],
  },
  {
    title: "Education",
    description: "Tell us about your educational background.",
    fields: [
      { name: "education", label: "Highest education", placeholder: "e.g. Bachelor's, Master's, PhD" },
      { name: "field_of_study", label: "Field of study", placeholder: "e.g. Computer Engineering" },
      { name: "qualifications", label: "Other qualifications", placeholder: "Degrees, courses or training" },
    ],
  },
  {
    title: "Career & experience",
    description: "Help us understand your professional journey.",
    fields: [
      { name: "current_role", label: "Current role or occupation", placeholder: "Your current position" },
      { name: "organization", label: "Organization or industry", placeholder: "Where do you work?" },
      { name: "experience", label: "Professional experience", placeholder: "Briefly describe your experience" },
      { name: "career_goals", label: "Career goals", placeholder: "Where would you like to be in the future?" },
    ],
  },
  {
    title: "Skills & interests",
    description: "What are you good at, and what do you enjoy?",
    fields: [
      { name: "skills", label: "Your skills", placeholder: "e.g. IT support, programming, communication" },
      { name: "interests", label: "Areas of interest", placeholder: "Topics or fields that interest you" },
      { name: "certifications", label: "Certifications", placeholder: "Completed or planned certifications" },
    ],
  },
  {
    title: "Learning & goals",
    description: "Let your assistant understand how you like to grow.",
    fields: [
      { name: "learning_preferences", label: "How do you prefer to learn?", placeholder: "e.g. Videos, practical projects, reading" },
      { name: "personal_goals", label: "Personal goals", placeholder: "What would you like to achieve?" },
    ],
  },
  {
    title: "Lifestyle & wellbeing",
    description: "Share anything that could help with your daily planning.",
    fields: [
      { name: "daily_routine", label: "Typical daily routine", placeholder: "Briefly describe your usual day" },
      { name: "hobbies", label: "Hobbies and activities", placeholder: "What do you enjoy doing?" },
      { name: "wellness_goals", label: "Wellbeing goals", placeholder: "e.g. Better sleep, fitness, work-life balance" },
    ],
  },
] as const;

export default function ProfileWizard({
  userId,
  onComplete,
}: ProfileWizardProps) {
  const [profile, setProfile] = useState<ProfileData>(emptyProfile);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      if (!supabase) {
        setError("Supabase is not configured.");
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, profile_data")
        .eq("id", userId)
        .maybeSingle();

      if (!active) return;

      if (error) {
        setError(error.message);
      } else if (data) {
        const savedData = (data.profile_data ?? {}) as Partial<ProfileData>;

        setProfile({
          ...emptyProfile,
          ...savedData,
          full_name: data.full_name || savedData.full_name || "",
        });
      }

      setLoading(false);
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [userId]);

  function updateField(name: keyof ProfileData, value: string) {
    setProfile((current) => ({
      ...current,
      [name]: value,
    }));
  }

  async function saveProfile(completed: boolean) {
    if (!supabase) {
      setError("Supabase is not configured.");
      return;
    }

    setSaving(true);
    setError("");

    const { error } = await supabase.from("profiles").upsert(
      {
        id: userId,
        full_name: profile.full_name.trim() || null,
        profile_data: profile,
        onboarding_completed: completed,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    setSaving(false);

    if (error) {
      setError(error.message);
      return;
    }

    if (completed) {
      onComplete();
    } else {
      setStep((current) => Math.min(current + 1, sections.length - 1));
    }
  }

  if (loading) {
    return <div className="profile-wizard-loading">Preparing your profile...</div>;
  }

  const currentSection = sections[step];
  const progress = ((step + 1) / sections.length) * 100;

  return (
    <main className="profile-wizard-page">
      <section className="profile-wizard-card">
        <div className="wizard-brand">
          <div className="wizard-brand-icon">✦</div>
          <span>LifeAdmin <strong>AI</strong></span>
        </div>

        <div className="wizard-intro">
          <span className="wizard-eyebrow">YOUR PERSONAL SPACE</span>
          <h1>Let's make LifeAdmin yours.</h1>
          <p>
            A little about you helps your assistant provide more relevant
            support for your everyday life, career and goals.
          </p>
        </div>

        <div className="wizard-progress-info">
          <span>Profile setup</span>
          <span>Step {step + 1} of {sections.length}</span>
        </div>

        <div className="wizard-progress-track">
          <div
            className="wizard-progress-fill"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="wizard-section-heading">
          <h2>{currentSection.title}</h2>
          <p>{currentSection.description}</p>
        </div>

        <div className="wizard-fields">
          {currentSection.fields.map((field) => (
            <label className="wizard-field" key={field.name}>
              <span>{field.label}</span>
              <input
                type={"type" in field ? field.type : "text"}
                value={profile[field.name]}
                onChange={(event) =>
                  updateField(field.name, event.target.value)
                }
                placeholder={"placeholder" in field ? field.placeholder : ""}
              />
            </label>
          ))}
        </div>

        {error && <p className="wizard-error">{error}</p>}

        <div className="wizard-actions">
          <button
            type="button"
            className="wizard-back"
            onClick={() => setStep((current) => Math.max(0, current - 1))}
            disabled={step === 0 || saving}
          >
            Back
          </button>

          <button
            type="button"
            className="wizard-next"
            onClick={() => saveProfile(step === sections.length - 1)}
            disabled={saving}
          >
            {saving
              ? "Saving..."
              : step === sections.length - 1
                ? "Finish setup"
                : "Save & continue"}
          </button>
        </div>

        <p className="wizard-privacy-note">
          Your information is saved securely in your personal profile.
          You can update it later.
        </p>
      </section>
    </main>
  );
}
