
import { useState } from "react";
import type { MouseEvent } from "react";
import { supabase } from "../lib/supabase";
import {
  Sparkles,
  Target,
  TrendingUp,
  BookOpen,
  PlayCircle,
  CheckCircle2,
  Clock,
  Lightbulb,
  RefreshCw,
  ArrowUpRight,
  GraduationCap,
  BriefcaseBusiness,
  AlertCircle,
} from "lucide-react";
import "./CareerRoadmap.css";

interface Milestone {
  title: string;
  description: string;
  action_items: string[];
  skills: string[];
}

interface RoadmapPhase {
  phase: string;
  duration: string;
  objective: string;
  milestones: Milestone[];
}

interface LearningResource {
  title: string;
  channel: string;
  reason: string;
  youtube_search_url: string;
}

interface CareerRoadmapData {
  career_assessment: {
    summary: string;
    recommended_direction: string;
    strengths: string[];
    skill_gaps: string[];
    reasoning: string;
  };
  roadmap: RoadmapPhase[];
  learning_resources: LearningResource[];
  next_steps: string[];
}
const API_BASE_URL = (
  import.meta.env.VITE_API_URL || ""
).trim().replace(/\/$/, "");
export default function CareerRoadmap() {
  const [roadmap, setRoadmap] = useState<CareerRoadmapData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [generated, setGenerated] = useState(false);

  const generateRoadmap = async (
    event?: MouseEvent<HTMLButtonElement>
  ) => {
    // Prevent accidental form submission and page refresh.
    event?.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      if (!supabase) {
        throw new Error("Supabase is not configured.");
      }

      // 1. Verify the signed-in user.
      let { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) {
        throw new Error("Unable to verify your login. Please sign in again.");
      }

      let session = sessionData.session;

      if (!session?.access_token) {
        const refreshResult = await supabase.auth.refreshSession();

        if (refreshResult.error) {
          throw new Error("Your login session has expired. Please sign in again.");
        }

        session = refreshResult.data.session;
      }

      if (!session?.access_token || !session.user) {
        throw new Error("You are not signed in. Please sign in again.");
      }

      // 2. Retrieve the user's saved profile from Supabase.
      const { data: profileRecord, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, profile_data")
        .eq("id", session.user.id)
        .maybeSingle();

      if (profileError) {
        console.error("Profile retrieval error:", profileError);
        throw new Error(
          "Unable to retrieve your saved profile. Please check your profile settings and try again."
        );
      }

      if (!profileRecord) {
        throw new Error(
          "Your profile was not found. Please complete and save your profile first."
        );
      }

      const profileData =
        profileRecord.profile_data &&
        typeof profileRecord.profile_data === "object" &&
        !Array.isArray(profileRecord.profile_data)
          ? profileRecord.profile_data
          : {};

      const hasProfileInformation = Object.entries(profileData).some(
        ([key, value]) =>
          !["full_name", "location"].includes(key) &&
          value !== null &&
          value !== undefined &&
          String(value).trim() !== ""
      );

      if (!hasProfileInformation) {
        throw new Error(
          "Your profile does not contain enough information. Please add your education, skills, experience, interests and career goals, then save your profile."
        );
      }

      console.log("Profile retrieved successfully. Requesting AI roadmap...");

      // 3. Ask the backend to analyze the saved profile using Groq AI.
      // The backend retrieves the same user's profile using their authenticated ID.
      const response = await fetch(
  `${API_BASE_URL}/api/career/roadmap`,
  {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const responseText = await response.text();

      let result: any;

      try {
        result = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error(
          "The server returned an invalid response. Please check the backend."
        );
      }

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error(
            "Authentication failed. Please sign out and sign in again."
          );
        }

        if (response.status === 404) {
          throw new Error(
            result.detail || "Please complete your profile first."
          );
        }

        throw new Error(
          result.detail ||
            `Roadmap generation failed. Server error: ${response.status}`
        );
      }

      // 4. Validate the AI-generated roadmap.
      if (
        !result.career_assessment ||
        !Array.isArray(result.roadmap) ||
        !Array.isArray(result.learning_resources) ||
        !Array.isArray(result.next_steps)
      ) {
        console.error("Incomplete roadmap response:", result);
        throw new Error(
          "The AI returned an incomplete roadmap. Please try again."
        );
      }

      // 5. Display the personalized roadmap without refreshing the page.
      setRoadmap(result as CareerRoadmapData);
      setGenerated(true);

      console.log("Personalized career roadmap generated successfully.");
    } catch (err) {
      console.error("Career roadmap error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="career-roadmap">
      <div className="career-hero">
        <div className="career-hero-content">
          <span className="career-eyebrow">
            <Sparkles size={15} /> YOUR PERSONAL AI CAREER MENTOR
          </span>

          <h1>Design a career you love.</h1>

          <p>
            Discover your potential, identify your skill gaps, and follow
            a personalized roadmap to achieve your professional goals.
          </p>

          <button
            type="button"
            className="career-generate-btn"
            onClick={generateRoadmap}
            disabled={loading}
          >
            {loading ? (
              <>
                <RefreshCw size={17} className="career-spin" />
                Analyzing your profile...
              </>
            ) : (
              <>
                <Sparkles size={17} />
                {generated ? "Regenerate my roadmap" : "Explore my career roadmap"}
              </>
            )}
          </button>
        </div>

        <div className="career-hero-icon">
          <TrendingUp size={76} strokeWidth={1.2} />
          <Sparkles className="career-floating-sparkle" size={25} />
        </div>
      </div>

      {error && (
        <div className="career-error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}

      {!roadmap && !loading && (
        <div className="career-welcome">
          <div className="career-welcome-icon">
            <GraduationCap size={34} />
          </div>

          <h2>Your next chapter starts here</h2>

          <p>
            Your AI mentor will analyze your saved profile and prepare
            a career development plan based on your education, experience,
            skills, interests, and ambitions.
          </p>

          <div className="career-feature-grid">
            <div>
              <Target size={23} />
              <strong>Career direction</strong>
              <span>Find suitable career opportunities.</span>
            </div>

            <div>
              <BookOpen size={23} />
              <strong>Learning pathway</strong>
              <span>Discover skills and certifications.</span>
            </div>

            <div>
              <BriefcaseBusiness size={23} />
              <strong>Career readiness</strong>
              <span>Build experience and professional confidence.</span>
            </div>
          </div>
        </div>
      )}

      {loading && (
        <div className="career-loading">
          <div className="career-loader-icon">
            <Sparkles size={30} />
          </div>
          <h3>Your AI mentor is analyzing your profile...</h3>
          <p>
            Reviewing your education, qualifications, skills, experience
            and career goals to build your personalized roadmap.
          </p>
        </div>
      )}

      {roadmap && !loading && (
        <>
          <section className="career-section">
            <div className="career-section-heading">
              <div>
                <span>01 · YOUR CAREER PROFILE</span>
                <h2>Your career assessment</h2>
              </div>
              <Target size={26} />
            </div>

            <div className="career-assessment-card">
              <h3>
                <Sparkles size={19} />
                {roadmap.career_assessment.recommended_direction}
              </h3>

              <p>{roadmap.career_assessment.summary}</p>

              <div className="career-reasoning">
                <Lightbulb size={19} />
                <p>{roadmap.career_assessment.reasoning}</p>
              </div>

              <div className="career-two-columns">
                <div className="career-info-box">
                  <h4>Your strengths</h4>
                  {roadmap.career_assessment.strengths.map((item, index) => (
                    <div className="career-list-item" key={index}>
                      <CheckCircle2 size={16} />
                      {item}
                    </div>
                  ))}
                </div>

                <div className="career-info-box">
                  <h4>Skills to develop</h4>
                  {roadmap.career_assessment.skill_gaps.map((item, index) => (
                    <div className="career-list-item" key={index}>
                      <TrendingUp size={16} />
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="career-section">
            <div className="career-section-heading">
              <div>
                <span>02 · YOUR ACTION PLAN</span>
                <h2>Your career roadmap</h2>
              </div>
              <TrendingUp size={26} />
            </div>

            <div className="career-timeline">
              {roadmap.roadmap.map((phase, phaseIndex) => (
                <div className="career-phase" key={phaseIndex}>
                  <div className="career-phase-marker">
                    {phaseIndex + 1}
                  </div>

                  <div className="career-phase-card">
                    <div className="career-phase-top">
                      <div>
                        <span>PHASE {phaseIndex + 1}</span>
                        <h3>{phase.phase}</h3>
                      </div>

                      <div className="career-duration">
                        <Clock size={14} />
                        {phase.duration}
                      </div>
                    </div>

                    <p className="career-objective">{phase.objective}</p>

                    {phase.milestones.map((milestone, index) => (
                      <div className="career-milestone" key={index}>
                        <h4>
                          <CheckCircle2 size={17} />
                          {milestone.title}
                        </h4>

                        <p>{milestone.description}</p>

                        <strong>Action items</strong>
                        <ul>
                          {milestone.action_items.map((action, i) => (
                            <li key={i}>{action}</li>
                          ))}
                        </ul>

                        <div className="career-skill-tags">
                          {milestone.skills.map((skill, i) => (
                            <span key={i}>{skill}</span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="career-section">
            <div className="career-section-heading">
              <div>
                <span>03 · KEEP LEARNING</span>
                <h2>Your learning resources</h2>
              </div>
              <BookOpen size={26} />
            </div>

            <div className="career-resource-grid">
              {roadmap.learning_resources.map((resource, index) => (
                <div className="career-resource-card" key={index}>
                  <div className="career-youtube-icon">
                    <PlayCircle size={23} />
                  </div>

                  <span>RECOMMENDED RESOURCE</span>
                  <h3>{resource.title}</h3>
                  <strong>{resource.channel}</strong>
                  <p>{resource.reason}</p>

                  <a
                    href={resource.youtube_search_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Explore on YouTube
                    <ArrowUpRight size={15} />
                  </a>
                </div>
              ))}
            </div>
          </section>

          <section className="career-next-steps">
            <div className="career-next-icon">
              <Sparkles size={25} />
            </div>

            <div>
              <span>YOUR FIRST MOVES</span>
              <h2>Start with these next steps</h2>

              <ol>
                {roadmap.next_steps.map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
