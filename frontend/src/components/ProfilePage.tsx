
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./ProfilePage.css";

const sections = [
  {
    title: "Personal details",
    fields: [
      { name: "full_name", label: "Full name" },
      { name: "location", label: "Location" },
      { name: "date_of_birth", label: "Date of birth", type: "date" },
    ],
  },
  {
    title: "Health and nutrition profile",
    fields: [
      { name: "gender", label: "Gender" },
      { name: "height_cm", label: "Height (cm)", type: "number" },
      { name: "weight_kg", label: "Weight (kg)", type: "number" },
      { name: "activity_level", label: "Activity level" },
      { name: "dietary_preferences", label: "Dietary preferences" },
      { name: "food_allergies", label: "Food allergies or restrictions" },
    ],
  },
  {
    title: "Education",
    fields: [
      { name: "education", label: "Highest education" },
      { name: "field_of_study", label: "Field of study" },
      { name: "qualifications", label: "Other qualifications" },
    ],
  },
  {
    title: "Career and experience",
    fields: [
      { name: "current_role", label: "Current role" },
      { name: "organization", label: "Organization" },
      { name: "experience", label: "Professional experience" },
      { name: "career_goals", label: "Career goals" },
    ],
  },
  {
    title: "Skills and interests",
    fields: [
      { name: "skills", label: "Skills" },
      { name: "interests", label: "Interests" },
      { name: "certifications", label: "Certifications" },
    ],
  },
  {
    title: "Learning and personal goals",
    fields: [
      { name: "learning_preferences", label: "Learning preferences" },
      { name: "personal_goals", label: "Personal goals" },
    ],
  },
  {
    title: "Lifestyle and wellbeing",
    fields: [
      { name: "daily_routine", label: "Daily routine" },
      { name: "hobbies", label: "Hobbies" },
      { name: "wellness_goals", label: "Wellbeing goals" },
    ],
  },
] as const;

type Profile = Record<string, string>;

export default function ProfilePage() {
  const [userId, setUserId] = useState("");
  const [profile, setProfile] = useState<Profile>({});
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    async function loadProfile() {
      if (!supabase) {
        setError("Supabase is not configured.");
        setLoading(false);
        return;
      }

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        setError("Unable to identify your account. Please sign in again.");
        setLoading(false);
        return;
      }

      setUserId(authData.user.id);

      const { data, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, profile_data")
        .eq("id", authData.user.id)
        .maybeSingle();

      if (profileError) {
        setError(profileError.message);
      } else {
        const saved = (data?.profile_data ?? {}) as Profile;

        setProfile({
          ...saved,
          full_name: data?.full_name || saved.full_name || "",
        });
      }

      setLoading(false);
    }

    loadProfile();
  }, []);

  function updateField(name: string, value: string) {
    setProfile(current => ({ ...current, [name]: value }));
    setSuccess("");
  }

  async function saveProfile() {
    if (!supabase || !userId) return;

    setSaving(true);
    setError("");
    setSuccess("");

    const updatedProfile = {
      ...profile,
      full_name: (profile.full_name ?? "").trim(),
    };

    const { error: saveError } = await supabase
      .from("profiles")
      .update({
        full_name: updatedProfile.full_name || null,
        profile_data: updatedProfile,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId);

    setSaving(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setProfile(updatedProfile);
    setEditing(false);
    setSuccess("Your profile has been updated successfully.");
  }

  if (loading) {
    return <div className="profile-page-loading">Loading your profile...</div>;
  }

  return (
    <section className="profile-page">
      <div className="profile-page-heading">
        <div>
          <span className="profile-page-eyebrow">YOUR PERSONAL SPACE</span>
          <h2>My Profile</h2>
          <p>Your information, interests and goals in one place.</p>
        </div>

        <button
          className="profile-edit-button"
          onClick={() => {
            setEditing(value => !value);
            setError("");
            setSuccess("");
          }}
        >
          {editing ? "Cancel editing" : "Edit profile"}
        </button>
      </div>

      {error && <div className="profile-feedback error">{error}</div>}
      {success && <div className="profile-feedback success">{success}</div>}

      {sections.map(section => (
        <div className="profile-section" key={section.title}>
          <h3>{section.title}</h3>

          <div className="profile-fields">
            {section.fields.map(field => {
              const isTextarea = [
                "experience",
                "career_goals",
                "skills",
                "interests",
                "qualifications",
                "certifications",
                "learning_preferences",
                "personal_goals",
                "daily_routine",
                "hobbies",
                "wellness_goals",
                "dietary_preferences",
                "food_allergies",
              ].includes(field.name);

              return (
                <label className="profile-field" key={field.name}>
                  <span>{field.label}</span>

                  {editing ? (
                    isTextarea ? (
                      <textarea
                        value={profile[field.name] ?? ""}
                        onChange={event =>
                          updateField(field.name, event.target.value)
                        }
                        placeholder={`Enter ${field.label.toLowerCase()}`}
                        rows={3}
                      />
                    ) : (
                      <input
                        type={"type" in field ? field.type : "text"}
                        min={
                          field.name === "height_cm" ? 50 :
                          field.name === "weight_kg" ? 10 :
                          undefined
                        }
                        value={profile[field.name] ?? ""}
                        onChange={event =>
                          updateField(field.name, event.target.value)
                        }
                        placeholder={`Enter ${field.label.toLowerCase()}`}
                      />
                    )
                  ) : (
                    <strong>
                      {profile[field.name]?.trim() || "Not added yet"}
                    </strong>
                  )}
                </label>
              );
            })}
          </div>
        </div>
      ))}

      {editing && (
        <div className="profile-save-area">
          <button
            className="profile-save-button"
            onClick={saveProfile}
            disabled={saving}
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      )}
    </section>
  );
}
