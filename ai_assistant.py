
import os
import json
from datetime import date
from urllib.parse import quote_plus
from groq import Groq

CATEGORIES = [
    "Personal", "Work", "Finance",
    "Health", "Education", "Other"
]

PRIORITIES = ["low", "medium", "high", "urgent"]


def get_groq_client():
    api_key = os.getenv("GROQ_API_KEY")

    if not api_key:
        raise ValueError(
            "GROQ_API_KEY is missing. Configure it in Codespaces secrets."
        )

    return Groq(
        api_key=api_key,
        timeout=30.0,
        max_retries=2,
    )


def generate_task_plan(user_message, existing_tasks=None):
    if not isinstance(user_message, str) or not user_message.strip():
        raise ValueError("Please enter your instructions.")

    if existing_tasks is None:
        existing_tasks = []

    client = get_groq_client()
    today = date.today().isoformat()

    tasks_json = json.dumps(existing_tasks, ensure_ascii=False)

    system_prompt = f"""
You are LifeAdmin AI, an intelligent personal administration assistant.

Today's date is {today}.

The user's EXISTING DASHBOARD TASKS are provided below.
Use these actual tasks when answering questions about the user's schedule.

EXISTING TASKS:
{tasks_json}

IMPORTANT RULES:

1. If the user asks to list, show, or view tasks, answer using the existing dashboard tasks.
2. For "today's tasks", include only tasks whose date matches today's date: {today}.
3. Include each matching task's title, time, priority, and completion status when available.
4. If there are no matching tasks, clearly say so.
5. Never invent existing tasks or pretend that a task exists.
6. If the user asks about completed or pending tasks, use the actual done field.
7. If the user asks to create, add, or schedule a new task, extract only the newly requested task.
8. Do not return existing dashboard tasks in the tasks array. That array is only for NEW tasks.
9. For general questions, respond helpfully without creating tasks.
10. Never claim that a task has been saved. The application will handle that.
11. Use only these categories: Personal, Work, Finance, Health, Education, Other.
12. Use only these priorities: low, medium, high, urgent.
13. Convert clear deadlines into YYYY-MM-DD format.
14. Use null when no deadline is specified.
15. Return no more than 8 new tasks.

Return valid JSON only, using this structure:

{{
    "assistant_message": "Your helpful response to the user",
    "tasks": [
        {{
            "title": "New task title",
            "description": "Task description",
            "category": "Work",
            "priority": "medium",
            "due_date": "YYYY-MM-DD"
        }}
    ]
}}

If the user is only asking a question or viewing existing tasks,
return an empty tasks array.
"""

    response = client.chat.completions.create(
        model="openai/gpt-oss-20b",
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message.strip()}
        ],
        response_format={"type": "json_object"},
        max_completion_tokens=2000,
    )

    content = response.choices[0].message.content

    if not content:
        raise ValueError("Groq returned an empty response.")

    try:
        result = json.loads(content)
    except json.JSONDecodeError as exc:
        raise ValueError("Groq returned invalid JSON.") from exc

    if not isinstance(result, dict):
        raise ValueError("Invalid AI response structure.")

    tasks = result.get("tasks", [])

    if not isinstance(tasks, list) or len(tasks) > 8:
        raise ValueError("AI returned an invalid tasks list.")

    validated_tasks = []

    for task in tasks:
        if not isinstance(task, dict):
            raise ValueError("Invalid task format.")

        title = task.get("title")

        if not isinstance(title, str) or not title.strip():
            raise ValueError("Invalid task title.")

        category = task.get("category")
        if category not in CATEGORIES:
            category = "Other"

        priority = task.get("priority")
        if priority not in PRIORITIES:
            priority = "medium"

        due_date = task.get("due_date")

        if due_date in ("", "null", None):
            due_date = None
        else:
            try:
                due_date = date.fromisoformat(due_date).isoformat()
            except (ValueError, TypeError):
                raise ValueError(
                    f"Invalid deadline for task: {title}"
                )

        description = task.get("description", "")
        if not isinstance(description, str):
            description = str(description)

        validated_tasks.append({
            "title": title.strip(),
            "description": description.strip(),
            "category": category,
            "priority": priority,
            "due_date": due_date,
        })

    assistant_message = result.get(
        "assistant_message",
        "How can I help you organize your day?"
    )

    if not isinstance(assistant_message, str):
        assistant_message = "How can I help you organize your day?"

    return {
        "assistant_message": assistant_message,
        "tasks": validated_tasks,
    }


def generate_career_roadmap(profile):

    if not isinstance(profile, dict):
        raise ValueError("Invalid profile information.")

    # Only use information actually provided in the saved profile.
    allowed_fields = [
        "full_name",
        "location",
        "date_of_birth",
        "education",
        "field_of_study",
        "qualifications",
        "current_role",
        "organization",
        "experience",
        "career_goals",
        "skills",
        "interests",
        "certifications",
        "learning_preferences",
        "personal_goals",
        "daily_routine",
        "hobbies",
        "wellness_goals",
    ]

    clean_profile = {}

    for field in allowed_fields:
        value = profile.get(field)

        if value is not None and str(value).strip():
            clean_profile[field] = value

    if not clean_profile:
        raise ValueError(
            "Please complete your profile before generating a career roadmap."
        )

    client = get_groq_client()

    prompt = f"""
You are an experienced career mentor, career counsellor,
and professional development coach.

Create a personalized and practical career roadmap using
ONLY the information in the user's saved profile below.

USER PROFILE:
{json.dumps(clean_profile, ensure_ascii=False, default=str)}

IMPORTANT RULES:
1. Never invent qualifications, degrees, employers, job titles,
   years of experience, certifications, or achievements.
2. Do not assume information that is not present in the profile.
3. If information is missing, acknowledge that it was not provided.
4. Make recommendations realistic and relevant to the user's
   actual education, skills, interests, and career goals.
5. Prioritize practical learning, relevant certifications,
   manageable projects, portfolio development, and career readiness.
6. Avoid recommending expensive or unnecessary courses.
7. Explain recommendations in clear, encouraging language.
8. Create exactly four roadmap phases, in chronological order.
9. Each phase must contain exactly three milestones.
10. Keep the response focused and actionable.

Return the required JSON structure.
Do not invent facts about the user.
The roadmap must contain exactly four phases.
Each phase must contain exactly three milestones.
Provide approximately four to six relevant learning resources.
"""

    response_schema = {
        "type": "object",
        "properties": {
            "career_assessment": {
                "type": "object",
                "properties": {
                    "summary": {"type": "string"},
                    "recommended_direction": {"type": "string"},
                    "strengths": {
                        "type": "array",
                        "items": {"type": "string"}
                    },
                    "skill_gaps": {
                        "type": "array",
                        "items": {"type": "string"}
                    },
                    "reasoning": {"type": "string"}
                },
                "required": [
                    "summary",
                    "recommended_direction",
                    "strengths",
                    "skill_gaps",
                    "reasoning"
                ],
                "additionalProperties": False
            },
            "roadmap": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "phase": {"type": "string"},
                        "duration": {"type": "string"},
                        "objective": {"type": "string"},
                        "milestones": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "title": {"type": "string"},
                                    "description": {"type": "string"},
                                    "action_items": {
                                        "type": "array",
                                        "items": {"type": "string"}
                                    },
                                    "skills": {
                                        "type": "array",
                                        "items": {"type": "string"}
                                    }
                                },
                                "required": [
                                    "title",
                                    "description",
                                    "action_items",
                                    "skills"
                                ],
                                "additionalProperties": False
                            }
                        }
                    },
                    "required": [
                        "phase",
                        "duration",
                        "objective",
                        "milestones"
                    ],
                    "additionalProperties": False
                }
            },
            "learning_resources": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "title": {"type": "string"},
                        "channel": {"type": "string"},
                        "reason": {"type": "string"},
                        "search_query": {"type": "string"}
                    },
                    "required": [
                        "title",
                        "channel",
                        "reason",
                        "search_query"
                    ],
                    "additionalProperties": False
                }
            },
            "next_steps": {
                "type": "array",
                "items": {"type": "string"}
            }
        },
        "required": [
            "career_assessment",
            "roadmap",
            "learning_resources",
            "next_steps"
        ],
        "additionalProperties": False
    }

    try:
        completion = client.chat.completions.create(
            model="openai/gpt-oss-20b",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a precise career mentor. "
                        "Use only the supplied profile. Never invent "
                        "facts about the user. Return the requested "
                        "structured JSON response."
                    ),
                },
                {
                    "role": "user",
                    "content": prompt,
                },
            ],
            response_format={
                "type": "json_schema",
                "json_schema": {
                    "name": "career_roadmap",
                    "strict": True,
                    "schema": response_schema
                }
            },
            temperature=0.3,
            max_tokens=5000,
        )

        content = completion.choices[0].message.content

        if not content:
            raise ValueError("The AI returned an empty response.")

        roadmap_data = json.loads(content)

        required_keys = [
            "career_assessment",
            "roadmap",
            "learning_resources",
            "next_steps",
        ]

        for key in required_keys:
            if key not in roadmap_data:
                raise ValueError(
                    f"The AI response is missing the required section: {key}"
                )

        if not isinstance(roadmap_data["roadmap"], list):
            raise ValueError("The roadmap format is invalid.")

        if len(roadmap_data["roadmap"]) != 4:
            raise ValueError("The AI did not return exactly four roadmap phases.")

        if not isinstance(roadmap_data["learning_resources"], list):
            raise ValueError("The learning resources format is invalid.")

        # Create real YouTube search links instead of inventing video URLs.
        for resource in roadmap_data["learning_resources"]:
            search_query = (
                resource.get("search_query") or resource.get("title", "")
            )

            resource["youtube_url"] = (
                "https://www.youtube.com/results?search_query="
                + quote_plus(str(search_query))
            )

        return roadmap_data

    except json.JSONDecodeError as error:
        raise ValueError(
            "The AI returned an invalid roadmap format. Please try again."
        ) from error

    except Exception:
        raise

def generate_nutrition_plan(profile, meals, nutrition_totals):
    """
    Generate personalized nutrition and exercise guidance.

    Food calorie and nutrient estimates are calculated separately
    by the application. The AI interprets those estimates.
    """

    if not isinstance(profile, dict):
        raise ValueError("Invalid health profile.")

    if not isinstance(meals, list):
        raise ValueError("Invalid meal information.")

    if not isinstance(nutrition_totals, dict):
        raise ValueError("Invalid nutrition totals.")

    allowed_fields = [
        "date_of_birth",
        "gender",
        "height_cm",
        "weight_kg",
        "activity_level",
        "dietary_preferences",
        "food_allergies",
        "wellness_goals",
    ]

    clean_profile = {
        field: profile[field]
        for field in allowed_fields
        if profile.get(field) not in (None, "")
    }

    if not clean_profile.get("height_cm") or not clean_profile.get("weight_kg"):
        raise ValueError(
            "Please add your height and weight in My Profile first."
        )

    try:
        height = float(clean_profile["height_cm"]) / 100
        weight = float(clean_profile["weight_kg"])

        if height <= 0 or weight <= 0:
            raise ValueError()

    except (ValueError, TypeError):
        raise ValueError("Please enter valid height and weight.")

    bmi = round(weight / (height * height), 1)

    age = None
    dob = clean_profile.get("date_of_birth")

    if dob:
        try:
            birth_date = date.fromisoformat(str(dob))
            today = date.today()

            age = today.year - birth_date.year - (
                (today.month, today.day) <
                (birth_date.month, birth_date.day)
            )
        except ValueError:
            age = None

    if age is None:
        bmi_category = (
            "Age unknown: adult BMI categories cannot be applied safely."
        )
    elif age < 18:
        bmi_category = (
            "Under 18: adult BMI categories must not be used."
        )
    else:
        if bmi < 18.5:
            bmi_category = "Underweight screening range"
        elif bmi < 25:
            bmi_category = "Healthy-weight screening range"
        elif bmi < 30:
            bmi_category = "Overweight screening range"
        else:
            bmi_category = "Obesity screening range"

    health_summary = {
        "age": age,
        "height_cm": clean_profile["height_cm"],
        "weight_kg": clean_profile["weight_kg"],
        "bmi": bmi,
        "bmi_category": bmi_category,
    }

    client = get_groq_client()

    prompt = f"""
You are LifeAdmin AI's nutrition and fitness coach.

Create practical, balanced dietary and exercise guidance.

USER HEALTH PROFILE:
{json.dumps(clean_profile, ensure_ascii=False, default=str)}

HEALTH SUMMARY:
{json.dumps(health_summary, ensure_ascii=False)}

TODAY'S MEALS:
{json.dumps(meals, ensure_ascii=False, default=str)}

CALCULATED NUTRITION TOTALS:
{json.dumps(nutrition_totals, ensure_ascii=False, default=str)}

IMPORTANT INSTRUCTIONS:

1. Base your advice on the supplied information only.
2. Use familiar Pakistani and Indian foods.
3. Suggest practical foods such as roti, daal, rice,
   vegetables, seasonal fruits, eggs, chicken, fish,
   yogurt and other suitable alternatives.
4. Respect dietary preferences and allergies.
5. Identify possible nutritional gaps, such as insufficient
   protein, fibre, fruit, vegetables or dietary variety.
6. Do not claim a nutrient deficiency from one day's food log.
   Describe gaps as possible gaps and encourage balanced meals.
7. If the user has logged only one meal, gently encourage
   appropriate additional meals and snacks. Do not assume
   that one meal proves malnutrition.
8. If the user has not logged any meals, ask them to record food.
9. Offer suggestions based on foods the user wants to eat.
10. BMI is a screening tool, not a medical diagnosis.
11. For adults in the healthy BMI screening range, suggest
    general fitness, walking, strength and flexibility activities.
12. For adults in the overweight screening range, suggest
    gradual, sustainable activity such as walking and beginner
    strength exercises. Do not recommend extreme exercise
    or rapid weight loss.
13. For users under 18, do not apply adult BMI categories,
    calorie restriction or weight-loss plans. Recommend
    age-appropriate healthy habits and professional guidance.
14. If the user is pregnant, breastfeeding, has a medical
    condition or an eating disorder, avoid prescriptive calorie
    or weight-loss advice and recommend qualified professional
    guidance.
15. Never invent calories or nutrient measurements.
    Use the supplied calculated totals.
16. Be positive, respectful and non-judgmental.
17. Do not prescribe supplements or medication.

Return valid JSON only, with this structure:

{{
    "daily_summary": "A short assessment of today's recorded meals.",
    "nutrition_feedback": [
        "A possible nutrition gap or positive observation."
    ],
    "suggested_next_meal": [
        {{
            "meal": "Lunch",
            "foods": ["One roti", "Daal", "Salad"],
            "reason": "Why this meal is useful."
        }}
    ],
    "diet_plan": [
        {{
            "meal": "Breakfast",
            "suggestions": ["Egg", "Whole wheat roti"],
            "reason": "Balanced meal suggestion."
        }}
    ],
    "exercise_plan": [
        {{
            "activity": "Walking",
            "duration": "20 minutes",
            "reason": "A suitable beginner activity."
        }}
    ],
    "encouragement": "A positive motivational message.",
    "health_notice": "A brief appropriate health disclaimer."
}}
"""

    try:
        completion = client.chat.completions.create(
            model="openai/gpt-oss-20b",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a careful nutrition and fitness "
                        "assistant. Return valid JSON only. "
                        "Never invent medical facts or nutrition data."
                    )
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            response_format={"type": "json_object"},
            temperature=0.3,
            max_completion_tokens=3000,
        )

        content = completion.choices[0].message.content

        if not content:
            raise ValueError("The AI returned an empty nutrition plan.")

        result = json.loads(content)

        required_sections = [
            "daily_summary",
            "nutrition_feedback",
            "suggested_next_meal",
            "diet_plan",
            "exercise_plan",
            "encouragement",
            "health_notice",
        ]

        for section in required_sections:
            if section not in result:
                raise ValueError(
                    f"The nutrition response is missing {section}."
                )

        return {
            "health_summary": health_summary,
            **result,
        }

    except json.JSONDecodeError as error:
        raise ValueError(
            "The AI returned an invalid nutrition plan. Please try again."
        ) from error
