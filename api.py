
import os
import html
import json
import secrets
import logging
import requests

from datetime import datetime, timezone
from typing import List, Optional

from cryptography.fernet import Fernet, InvalidToken
from itsdangerous import (
    URLSafeTimedSerializer,
    BadSignature,
    SignatureExpired
)

from google_auth_oauthlib.flow import Flow

from fastapi import FastAPI, HTTPException, Header, Depends
from fastapi.responses import HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from supabase import create_client, Client
from apscheduler.schedulers.background import BackgroundScheduler

from ai_assistant import (
    generate_task_plan,
    generate_career_roadmap,
    generate_nutrition_plan,
)


# ============================================================
# CONFIGURATION
# ============================================================

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("lifeadmin")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

BREVO_API_KEY = os.getenv("BREVO_API_KEY")
BREVO_FROM_EMAIL = "itofficer987@gmail.com"
BREVO_SENDER_NAME = "LifeAdmin AI"

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")

GOOGLE_TOKEN_ENCRYPTION_KEY = os.getenv(
    "GOOGLE_TOKEN_ENCRYPTION_KEY"
)

GOOGLE_REDIRECT_URI = (
    "https://urban-bassoon-74j6qjjj94rhx75-8000.app.github.dev"
    "/api/google/callback"
)

GOOGLE_SCOPES = [
    "https://www.googleapis.com/auth/calendar.events"
]

if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
    raise RuntimeError("Supabase environment variables are missing.")

supabase: Client = create_client(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY
)


# ============================================================
# GOOGLE OAUTH SECURITY
# ============================================================

if not GOOGLE_TOKEN_ENCRYPTION_KEY:
    raise RuntimeError(
        "Google token encryption key is missing."
    )

fernet = Fernet(
    GOOGLE_TOKEN_ENCRYPTION_KEY.encode()
)

oauth_serializer = URLSafeTimedSerializer(
    GOOGLE_TOKEN_ENCRYPTION_KEY,
    salt="lifeadmin-google-oauth"
)


def encrypt_google_token(token: str) -> str:
    return fernet.encrypt(
        token.encode()
    ).decode()


def decrypt_google_token(token: str) -> str:
    return fernet.decrypt(
        token.encode()
    ).decode()


def create_google_oauth_state(
    user_id: str,
    code_verifier: str
) -> str:

    encrypted_verifier = encrypt_google_token(
        code_verifier
    )

    return oauth_serializer.dumps({
        "user_id": user_id,
        "code_verifier": encrypted_verifier
    })


def verify_google_oauth_state(state: str) -> dict:

    try:
        data = oauth_serializer.loads(
            state,
            max_age=600
        )

        return {
            "user_id": data["user_id"],
            "code_verifier": decrypt_google_token(
                data["code_verifier"]
            )
        }

    except (
        BadSignature,
        SignatureExpired,
        KeyError,
        InvalidToken
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                "Google connection request expired or invalid. "
                "Please try connecting again."
            )
        )


# ============================================================
# FASTAPI APPLICATION
# ============================================================

app = FastAPI(title="LifeAdmin AI API")

app.add_middleware(
    CORSMiddleware,
   allow_origins=[
    "https://lifeadmin-ai-1.onrender.com",
    "https://urban-bassoon-74j6qjjj94rhx75-5173.app.github.dev"
],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=[
        "Content-Type",
        "Accept",
        "Authorization"
    ],
)


# ============================================================
# REQUEST MODELS
# ============================================================

class ExistingTask(BaseModel):
    id: str
    title: str
    category: str = "Other"
    date: Optional[str] = None
    time: Optional[str] = None
    priority: str = "medium"
    done: bool = False


class ChatRequest(BaseModel):
    message: str
    existing_tasks: List[ExistingTask] = Field(
        default_factory=list
    )


class ReminderRequest(BaseModel):
    reminder_at: datetime
class MealFood(BaseModel):
    food_name: str
    quantity: float = Field(gt=0)
    unit: str = "serving"
    calories: float = Field(ge=0)
    protein_g: float = Field(default=0, ge=0)
    carbs_g: float = Field(default=0, ge=0)
    fat_g: float = Field(default=0, ge=0)
    fiber_g: float = Field(default=0, ge=0)


class MealLogRequest(BaseModel):
    meal_type: str
    foods: List[MealFood]
    meal_date: Optional[str] = None

# ============================================================
# AUTHENTICATION
# ============================================================

def get_current_user(
    authorization: Optional[str] = Header(default=None)
):

    if (
        not authorization
        or not authorization.startswith("Bearer ")
    ):
        raise HTTPException(
            status_code=401,
            detail="Authentication required."
        )

    token = authorization.replace(
        "Bearer ", "", 1
    ).strip()

    try:
        response = supabase.auth.get_user(token)
        user = response.user

        if not user:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token."
            )

        return {
            "id": str(user.id),
            "email": user.email
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception("Authentication failed.")

        raise HTTPException(
            status_code=401,
            detail="Authentication failed. Please sign in again."
        )


# ============================================================
# DATE HELPERS
# ============================================================

def parse_datetime(value):

    if not value:
        return None

    if isinstance(value, datetime):
        result = value

    else:
        result = datetime.fromisoformat(
            str(value).replace("Z", "+00:00")
        )

    if result.tzinfo is None:
        result = result.replace(
            tzinfo=timezone.utc
        )

    return result.astimezone(timezone.utc)


# ============================================================
# EMAIL SERVICE - BREVO
# ============================================================

def send_email(
    to_email: str,
    subject: str,
    message: str
):

    if not BREVO_API_KEY:
        logger.error("Brevo API key is missing.")
        return False

    if not to_email:
        logger.error("Recipient email address is missing.")
        return False

    safe_message = html.escape(message)

    payload = {
        "sender": {
            "name": BREVO_SENDER_NAME,
            "email": BREVO_FROM_EMAIL
        },

        "to": [
            {"email": to_email}
        ],

        "subject": subject,

        "htmlContent": f"""
            <div style="font-family: Arial, sans-serif;
                        max-width: 600px;
                        margin: auto;
                        padding: 20px;">

                <h2>LifeAdmin AI</h2>

                <p>{safe_message}</p>

                <p>
                    Stay organised and take care of your day.
                </p>

            </div>
        """
    }

    headers = {
        "accept": "application/json",
        "api-key": BREVO_API_KEY,
        "content-type": "application/json"
    }

    try:

        response = requests.post(
            "https://api.brevo.com/v3/smtp/email",
            json=payload,
            headers=headers,
            timeout=20
        )

        if response.status_code not in (200, 201, 202):

            logger.error(
                "Brevo email failed: HTTP %s - %s",
                response.status_code,
                response.text
            )

            return False

        logger.info(
            "Brevo accepted email for %s",
            to_email
        )

        return True

    except requests.RequestException:

        logger.exception(
            "Could not send email through Brevo."
        )

        return False


# ============================================================
# SINGLE-TIME EMAIL REMINDER SCHEDULER
# ============================================================

scheduler = BackgroundScheduler(
    timezone="UTC"
)


def process_reminders():
    """
    Sends email reminders when their scheduled time arrives.

    The sent_at field prevents normal repeated sends.
    """

    try:

        response = (
            supabase.table("task_reminders")
            .select("*")
            .eq("status", "pending")
            .execute()
        )

        reminders = response.data or []
        now = datetime.now(timezone.utc)

        for reminder in reminders:

            try:

                reminder_id = reminder["id"]
                task_id = reminder["task_id"]
                user_id = reminder["user_id"]

                if reminder.get("sent_at"):
                    continue

                reminder_at = parse_datetime(
                    reminder.get("due_at")
                )

                if not reminder_at or now < reminder_at:
                    continue

                # Check whether the task still exists.
                task_response = (
                    supabase.table("tasks")
                    .select("id, title, status")
                    .eq("id", task_id)
                    .eq("user_id", user_id)
                    .limit(1)
                    .execute()
                )

                if not task_response.data:

                    supabase.table(
                        "task_reminders"
                    ).update({
                        "status": "cancelled",
                        "updated_at": now.isoformat()
                    }).eq(
                        "id", reminder_id
                    ).execute()

                    continue

                task = task_response.data[0]

                # Do not remind users about completed tasks.
                if str(
                    task.get("status", "")
                ).lower() in ("completed", "done"):

                    supabase.table(
                        "task_reminders"
                    ).update({
                        "status": "cancelled",
                        "updated_at": now.isoformat()
                    }).eq(
                        "id", reminder_id
                    ).execute()

                    continue

                # Retrieve registered account email.
                user_response = (
                    supabase.auth.admin.get_user_by_id(
                        user_id
                    )
                )

                user = user_response.user
                email = user.email if user else None

                if not email:

                    logger.error(
                        "No email address found for user %s",
                        user_id
                    )

                    continue

                title = task.get(
                    "title",
                    "Your task"
                )

                sent = send_email(
                    email,
                    f"Your LifeAdmin AI reminder: {title}",
                    (
                        f"It's time for your scheduled task: {title}. "
                        "Open LifeAdmin AI to view your task."
                    )
                )

                if sent:

                    sent_time = datetime.now(
                        timezone.utc
                    ).isoformat()

                    supabase.table(
                        "task_reminders"
                    ).update({
                        "sent_at": sent_time,
                        "updated_at": sent_time
                    }).eq(
                        "id", reminder_id
                    ).is_(
                        "sent_at", "null"
                    ).execute()

                    logger.info(
                        "Reminder %s processed successfully.",
                        reminder_id
                    )

            except Exception:

                logger.exception(
                    "Error processing reminder %s",
                    reminder.get("id")
                )

    except Exception:

        logger.exception(
            "Reminder scheduler encountered an error."
        )


# ============================================================
# START AND STOP SCHEDULER
# ============================================================

@app.on_event("startup")
def start_scheduler():

    if not scheduler.running:

        scheduler.add_job(
            process_reminders,
            "interval",
            seconds=15,
            id="lifeadmin_reminder_checker",
            replace_existing=True,
            max_instances=1
        )

        scheduler.start()

        logger.info(
            "LifeAdmin email reminder scheduler started."
        )


@app.on_event("shutdown")
def stop_scheduler():

    if scheduler.running:
        scheduler.shutdown(wait=False)


# ============================================================
# GOOGLE CALENDAR CONNECTION - PKCE
# ============================================================

@app.post("/api/google/connect")
def connect_google_calendar(
    current_user=Depends(get_current_user)
):

    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:

        raise HTTPException(
            status_code=500,
            detail="Google OAuth credentials are not configured."
        )

    try:

        client_config = {
            "web": {
                "client_id": GOOGLE_CLIENT_ID,
                "client_secret": GOOGLE_CLIENT_SECRET,

                "auth_uri": (
                    "https://accounts.google.com/o/oauth2/auth"
                ),

                "token_uri": (
                    "https://oauth2.googleapis.com/token"
                ),

                "redirect_uris": [
                    GOOGLE_REDIRECT_URI
                ]
            }
        }

        # Generate a unique PKCE verifier.
        code_verifier = secrets.token_urlsafe(64)

        # Create Google OAuth flow with PKCE.
        flow = Flow.from_client_config(
            client_config,
            scopes=GOOGLE_SCOPES,
            code_verifier=code_verifier
        )

        flow.redirect_uri = GOOGLE_REDIRECT_URI

        # Preserve user ID and verifier in signed state.
        state = create_google_oauth_state(
            current_user["id"],
            code_verifier
        )

        authorization_url, _ = flow.authorization_url(
            access_type="offline",
            include_granted_scopes="true",
            prompt="consent",
            state=state
        )

        logger.info(
            "Google Calendar authorization initiated for user %s",
            current_user["id"]
        )

        return {
            "status": "success",
            "authorization_url": authorization_url
        }

    except Exception:

        logger.exception(
            "Could not start Google Calendar connection."
        )

        raise HTTPException(
            status_code=500,
            detail="Could not start Google Calendar connection."
        )


@app.get("/api/google/callback", response_class=HTMLResponse)
def google_calendar_callback(
    code: str,
    state: str
):

    state_data = verify_google_oauth_state(state)

    user_id = state_data["user_id"]
    code_verifier = state_data["code_verifier"]

    try:

        client_config = {
            "web": {
                "client_id": GOOGLE_CLIENT_ID,
                "client_secret": GOOGLE_CLIENT_SECRET,

                "auth_uri": (
                    "https://accounts.google.com/o/oauth2/auth"
                ),

                "token_uri": (
                    "https://oauth2.googleapis.com/token"
                ),

                "redirect_uris": [
                    GOOGLE_REDIRECT_URI
                ]
            }
        }

        # Recreate the flow with the original PKCE verifier.
        flow = Flow.from_client_config(
            client_config,
            scopes=GOOGLE_SCOPES,
            state=state,
            code_verifier=code_verifier
        )

        flow.redirect_uri = GOOGLE_REDIRECT_URI

        logger.info(
            "Google OAuth: exchanging authorization code."
        )

        flow.fetch_token(code=code)

        logger.info(
            "Google OAuth: token exchange successful."
        )

        credentials = flow.credentials

        if not credentials.refresh_token:

            raise HTTPException(
                status_code=400,
                detail=(
                    "Google did not provide a refresh token. "
                    "Please reconnect and approve access."
                )
            )

        # Encrypt tokens before storing in Supabase.
        token_data = {
            "user_id": user_id,

            "access_token": encrypt_google_token(
                credentials.token
            ),

            "refresh_token": encrypt_google_token(
                credentials.refresh_token
            ),

            "token_uri": credentials.token_uri,

            "scopes": list(
                credentials.scopes or GOOGLE_SCOPES
            ),

            "expiry": (
                credentials.expiry.isoformat()
                if credentials.expiry
                else None
            ),

            "updated_at": datetime.now(
                timezone.utc
            ).isoformat()
        }

        logger.info(
            "Google OAuth: saving tokens to Supabase."
        )

        supabase.table(
            "google_calendar_tokens"
        ).upsert(
            token_data,
            on_conflict="user_id"
        ).execute()

        logger.info(
            "Google OAuth: tokens saved successfully."
        )

        # Display a friendly confirmation page.
        return HTMLResponse(
            content="""
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">

                <title>Google Calendar Connected | LifeAdmin AI</title>

                <style>
                    * {
                        box-sizing: border-box;
                    }

                    body {
                        font-family: Arial, sans-serif;
                        background: linear-gradient(
                            135deg,
                            #eef2ff,
                            #f8fafc
                        );
                        min-height: 100vh;
                        margin: 0;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        padding: 20px;
                    }

                    .card {
                        background: white;
                        width: 100%;
                        max-width: 460px;
                        padding: 45px 30px;
                        border-radius: 20px;
                        text-align: center;
                        box-shadow: 0 12px 40px
                            rgba(30, 41, 59, 0.10);
                    }

                    .success-icon {
                        width: 78px;
                        height: 78px;
                        margin: 0 auto 22px;
                        background: #dcfce7;
                        color: #16a34a;
                        border-radius: 50%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 42px;
                        font-weight: bold;
                    }

                    h1 {
                        color: #172554;
                        font-size: 25px;
                        margin-bottom: 12px;
                    }

                    p {
                        color: #64748b;
                        font-size: 15px;
                        line-height: 1.7;
                        margin-bottom: 25px;
                    }

                    .status {
                        display: inline-block;
                        background: #dcfce7;
                        color: #15803d;
                        padding: 9px 18px;
                        border-radius: 30px;
                        font-size: 13px;
                        font-weight: bold;
                        margin-bottom: 25px;
                    }

                    .return-button {
                        display: block;
                        width: 100%;
                        padding: 15px 20px;
                        background: #4f46e5;
                        color: white;
                        text-decoration: none;
                        border-radius: 11px;
                        font-size: 15px;
                        font-weight: bold;
                        transition: background 0.2s;
                    }

                    .return-button:hover {
                        background: #4338ca;
                    }

                    .footer {
                        margin-top: 25px;
                        font-size: 12px;
                        color: #94a3b8;
                    }
                </style>
            </head>

            <body>

                <div class="card">

                    <div class="success-icon">
                        &#10003;
                    </div>

                    <h1>Google Calendar Connected!</h1>

                    <p>
                        Your Google Calendar has been
                        successfully connected to LifeAdmin AI.
                        You can now return to your dashboard.
                    </p>

                    <div class="status">
                        &#10003; Connection Successful
                    </div>

                    <a
                        class="return-button"
                        href="https://urban-bassoon-74j6qjjj94rhx75-5173.app.github.dev"
                    >
                        Return to LifeAdmin AI
                    </a>

                    <div class="footer">
                        LifeAdmin AI &mdash; Organise your life smarter.
                    </div>

                </div>

            </body>
            </html>
            """,
            status_code=200
        )

    except HTTPException:
        raise

    except Exception:

        logger.exception(
            "Google Calendar OAuth callback failed."
        )

        return HTMLResponse(
            content="""
            <!DOCTYPE html>
            <html>
            <head>
                <title>Connection Failed | LifeAdmin AI</title>
                <meta name="viewport"
                      content="width=device-width, initial-scale=1">
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        background: #f8fafc;
                        min-height: 100vh;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        margin: 0;
                        padding: 20px;
                    }
                    .card {
                        background: white;
                        padding: 40px 25px;
                        border-radius: 18px;
                        text-align: center;
                        max-width: 420px;
                    }
                    h2 { color: #b91c1c; }
                    p { color: #64748b; line-height: 1.6; }
                    a {
                        display: inline-block;
                        margin-top: 15px;
                        padding: 13px 22px;
                        background: #4f46e5;
                        color: white;
                        text-decoration: none;
                        border-radius: 9px;
                    }
                </style>
            </head>
            <body>
                <div class="card">
                    <h2>Connection Unsuccessful</h2>
                    <p>
                        We could not complete your Google Calendar
                        connection. Please return to LifeAdmin AI
                        and try again.
                    </p>
                    <a href="https://urban-bassoon-74j6qjjj94rhx75-5173.app.github.dev">
                        Return to LifeAdmin AI
                    </a>
                </div>
            </body>
            </html>
            """,
            status_code=500
        )


# ============================================================
# GOOGLE CALENDAR CONNECTION STATUS
# ============================================================

@app.get("/api/google/status")
def google_calendar_status(
    current_user=Depends(get_current_user)
):

    try:

        response = (
            supabase.table("google_calendar_tokens")
            .select("user_id, updated_at")
            .eq("user_id", current_user["id"])
            .limit(1)
            .execute()
        )

        connected = bool(
            response.data
        )

        return {
            "status": "success",
            "connected": connected
        }

    except Exception:

        logger.exception(
            "Could not check Google Calendar status."
        )

        raise HTTPException(
            status_code=500,
            detail="Could not check Google Calendar connection."
        )


# ============================================================
# HOME ENDPOINT
# ============================================================

@app.get("/")
def home():

    return {
        "status": "success",
        "message": "LifeAdmin AI backend is running."
    }


# ============================================================
# AI TASK PLANNING
# ============================================================

@app.post("/api/plan")
def create_plan(
    request: ChatRequest
):

    try:

        result = generate_task_plan(
            request.message,
            [
                task.model_dump()
                for task in request.existing_tasks
            ]
        )

        return result

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception:

        logger.exception(
            "AI planning service error."
        )

        raise HTTPException(
            status_code=500,
            detail="AI service encountered an error."
        )


# ============================================================
# GET USER REMINDERS
# ============================================================

@app.get("/api/reminders")
def get_reminders(
    current_user=Depends(get_current_user)
):

    try:

        response = (
            supabase.table("task_reminders")
            .select(
                "id, task_id, due_at, status, sent_at"
            )
            .eq(
                "user_id",
                current_user["id"]
            )
            .execute()
        )

        return {
            "status": "success",
            "reminders": response.data or []
        }

    except Exception:

        logger.exception(
            "Could not load reminders."
        )

        raise HTTPException(
            status_code=500,
            detail="Could not load reminders."
        )


# ============================================================
# CREATE OR UPDATE A USER REMINDER
# ============================================================

@app.post("/api/reminders/{task_id}/schedule")
def schedule_reminder(
    task_id: str,
    request: ReminderRequest,
    current_user=Depends(get_current_user)
):

    try:

        if request.reminder_at.tzinfo is None:

            raise HTTPException(
                status_code=400,
                detail=(
                    "Reminder date and time must include a timezone."
                )
            )

        reminder_at = request.reminder_at.astimezone(
            timezone.utc
        )

        now = datetime.now(
            timezone.utc
        )

        if reminder_at <= now:

            raise HTTPException(
                status_code=400,
                detail=(
                    "Please select a future reminder date and time."
                )
            )

        task_response = (
            supabase.table("tasks")
            .select("id, title, status")
            .eq("id", task_id)
            .eq("user_id", current_user["id"])
            .limit(1)
            .execute()
        )

        if not task_response.data:

            raise HTTPException(
                status_code=404,
                detail="Task not found."
            )

        task = task_response.data[0]

        if str(
            task.get("status", "")
        ).lower() in ("completed", "done"):

            raise HTTPException(
                status_code=400,
                detail=(
                    "Completed tasks cannot have active reminders."
                )
            )

        reminder_data = {

            "task_id": task_id,

            "user_id": current_user["id"],

            "due_at": reminder_at.isoformat(),

            "status": "pending",

            "first_reminded_at": None,

            "second_reminded_at": None,

            "missed_notified_at": None,

            "snoozed_until": None,

            "sent_at": None,

            "updated_at": now.isoformat()
        }

        supabase.table(
            "task_reminders"
        ).upsert(
            reminder_data,
            on_conflict="task_id"
        ).execute()

        return {

            "status": "success",

            "message": (
                "Email reminder scheduled successfully."
            ),

            "reminder_at": reminder_at.isoformat()
        }

    except HTTPException:
        raise

    except Exception:

        logger.exception(
            "Could not schedule task reminder."
        )

        raise HTTPException(
            status_code=500,
            detail="Could not schedule the reminder."
        )


# ============================================================
# CANCEL A REMINDER
# ============================================================

@app.post("/api/reminders/{task_id}/cancel")
def cancel_reminder(
    task_id: str,
    current_user=Depends(get_current_user)
):

    try:

        result = (
            supabase.table("task_reminders")
            .update({

                "status": "cancelled",

                "snoozed_until": None,

                "updated_at": datetime.now(
                    timezone.utc
                ).isoformat()

            })
            .eq(
                "task_id",
                task_id
            )
            .eq(
                "user_id",
                current_user["id"]
            )
            .eq(
                "status",
                "pending"
            )
            .execute()
        )

        return {

            "status": "success",

            "message": "Reminder cancelled.",

            "updated": len(
                result.data or []
            )
        }

    except Exception:

        logger.exception(
            "Could not cancel task reminder."
        )

        raise HTTPException(
            status_code=500,
            detail="Could not cancel the reminder."
        )


# ============================================================
# AI CAREER ROADMAP
# ============================================================

@app.get("/api/career/roadmap")
def get_career_roadmap(
    current_user=Depends(get_current_user)
):

    try:

        # Retrieve the signed-in user's saved profile.
        response = (
            supabase.table("profiles")
            .select("full_name, profile_data")
            .eq("id", current_user["id"])
            .maybe_single()
            .execute()
        )

        data = response.data or {}

        profile_data = data.get("profile_data") or {}

        if not isinstance(profile_data, dict):
            profile_data = {}

        # Combine the profile data with the account name.
        profile = {
            **profile_data,
            "full_name": (
                data.get("full_name")
                or profile_data.get("full_name")
                or ""
            ),
        }

        # Check whether the user has entered profile information.
        has_profile_information = any(
            str(value).strip()
            for key, value in profile.items()
            if key not in ["full_name", "location"]
            and value is not None
        )

        if not has_profile_information:

            raise HTTPException(
                status_code=404,
                detail=(
                    "Please complete your profile before "
                    "generating a career roadmap."
                )
            )

        # Generate the personalized AI career roadmap.
        roadmap = generate_career_roadmap(profile)

        return roadmap

    except HTTPException:
        raise

    except ValueError as error:

        logger.error(
            "Career roadmap validation error: %s",
            str(error)
        )

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception:

        # The full technical error is recorded in the backend
        # terminal, rather than exposed to the browser.
        logger.exception(
            "Career roadmap generation failed."
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "Unable to generate your career roadmap. "
                "Please check the backend logs and try again."
            )
        )


# ============================================================
# MEALS & NUTRITION
# ============================================================

def get_meal_date(value: Optional[str] = None) -> str:
    """Validate the requested meal date."""

    if value:
        try:
            return datetime.strptime(
                value, "%Y-%m-%d"
            ).date().isoformat()

        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="Invalid date. Use YYYY-MM-DD."
            )

    return datetime.now(timezone.utc).date().isoformat()


# ============================================================
# GET SAVED MEALS
# ============================================================

@app.get("/api/meals")
def get_meals(
    meal_date: Optional[str] = None,
    current_user=Depends(get_current_user)
):
    """Retrieve the signed-in user's meals for a date."""

    selected_date = get_meal_date(meal_date)

    try:
        response = (
            supabase.table("meal_logs")
            .select("*")
            .eq("user_id", current_user["id"])
            .eq("meal_date", selected_date)
            .order("created_at")
            .execute()
        )

        meals = response.data or []

        totals = {
            "calories": 0,
            "protein_g": 0,
            "carbs_g": 0,
            "fat_g": 0,
            "fiber_g": 0,
        }

        for meal in meals:
            for nutrient in totals:
                totals[nutrient] += float(
                    meal.get(nutrient) or 0
                )

        totals = {
            key: round(value, 1)
            for key, value in totals.items()
        }

        return {
            "meal_date": selected_date,
            "meals": meals,
            "meal_count": len(meals),
            "nutrition_totals": totals,
        }

    except Exception:
        logger.exception("Could not retrieve meals.")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve your meals."
        )


# ============================================================
# SAVE MEALS
# ============================================================

@app.post("/api/meals")
def save_meals(
    request: MealLogRequest,
    current_user=Depends(get_current_user)
):
    """Save foods belonging to a meal."""

    selected_date = get_meal_date(
        request.meal_date
    )

    allowed_meal_types = {
        "breakfast",
        "lunch",
        "dinner",
        "snack",
    }

    meal_type = request.meal_type.strip().lower()

    if meal_type not in allowed_meal_types:
        raise HTTPException(
            status_code=400,
            detail=(
                "Meal type must be breakfast, lunch, "
                "dinner or snack."
            )
        )

    if not request.foods:
        raise HTTPException(
            status_code=400,
            detail="Please add at least one food."
        )

    try:
        rows = []

        for food in request.foods:
            rows.append({
                "user_id": current_user["id"],
                "meal_date": selected_date,
                "meal_type": meal_type,
                "food_name": food.food_name.strip(),
                "quantity": food.quantity,
                "unit": food.unit,
                "calories": food.calories,
                "protein_g": food.protein_g,
                "carbs_g": food.carbs_g,
                "fat_g": food.fat_g,
                "fiber_g": food.fiber_g,
            })

        response = (
            supabase.table("meal_logs")
            .insert(rows)
            .execute()
        )

        return {
            "message": "Meal saved successfully.",
            "meals": response.data or [],
        }

    except Exception as error:
        logger.exception(
            "Could not save meals. Database error: %s",
            str(error)
        )

        raise HTTPException(
            status_code=500,
            detail="Could not save your meal."
        )


# ============================================================
# GENERATE AI NUTRITION PLAN
# ============================================================

@app.post("/api/nutrition/plan")
def create_nutrition_plan(
    meal_date: Optional[str] = None,
    current_user=Depends(get_current_user)
):
    """Generate nutrition guidance using profile and meal history."""

    selected_date = get_meal_date(meal_date)

    try:
        # Retrieve the user's saved health profile.
        profile_response = (
            supabase.table("profiles")
            .select("full_name, profile_data")
            .eq("id", current_user["id"])
            .maybe_single()
            .execute()
        )

        profile_record = profile_response.data or {}
        profile_data = (
            profile_record.get("profile_data") or {}
        )

        if not isinstance(profile_data, dict):
            profile_data = {}

        profile = {
            **profile_data,
            "full_name": (
                profile_record.get("full_name")
                or profile_data.get("full_name")
                or ""
            ),
        }

        # Retrieve this user's meals for the selected date.
        meals_response = (
            supabase.table("meal_logs")
            .select("*")
            .eq("user_id", current_user["id"])
            .eq("meal_date", selected_date)
            .order("created_at")
            .execute()
        )

        meals = meals_response.data or []

        # Calculate nutrition totals.
        totals = {
            "calories": 0,
            "protein_g": 0,
            "carbs_g": 0,
            "fat_g": 0,
            "fiber_g": 0,
        }

        for meal in meals:
            for nutrient in totals:
                totals[nutrient] += float(
                    meal.get(nutrient) or 0
                )

        totals = {
            key: round(value, 1)
            for key, value in totals.items()
        }

        # Generate personalized AI guidance.
        result = generate_nutrition_plan(
            profile,
            meals,
            totals
        )

        return {
            "meal_date": selected_date,
            "meal_count": len(meals),
            "nutrition_totals": totals,
            **result,
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception:
        logger.exception(
            "Nutrition plan generation failed."
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "Unable to generate your nutrition plan. "
                "Please try again."
            )
        )

def create_nutrition_plan(
    meal_date: Optional[str] = None,
    current_user=Depends(get_current_user)
):
    """Generate nutrition guidance using profile and meal history."""

    selected_date = get_meal_date(meal_date)

    try:
        # Retrieve the user's saved health profile.
        profile_response = (
            supabase.table("profiles")
            .select("full_name, profile_data")
            .eq("id", current_user["id"])
            .maybe_single()
            .execute()
        )

        profile_record = profile_response.data or {}
        profile_data = (
            profile_record.get("profile_data") or {}
        )

        if not isinstance(profile_data, dict):
            profile_data = {}

        profile = {
            **profile_data,
            "full_name": (
                profile_record.get("full_name")
                or profile_data.get("full_name")
                or ""
            ),
        }

        # Retrieve only this user's meals for the selected date.
        meals_response = (
            supabase.table("meal_logs")
            .select("*")
            .eq("user_id", current_user["id"])
            .eq("meal_date", selected_date)
            .order("created_at")
            .execute()
        )

        meals = meals_response.data or []

        # Calculate totals from the saved food entries.
        totals = {
            "calories": 0,
            "protein_g": 0,
            "carbs_g": 0,
            "fat_g": 0,
            "fiber_g": 0,
        }

        for meal in meals:
            for nutrient in totals:
                totals[nutrient] += float(
                    meal.get(nutrient) or 0
                )

        totals = {
            key: round(value, 1)
            for key, value in totals.items()
        }

        # Generate personalized AI guidance.
        result = generate_nutrition_plan(
            profile,
            meals,
            totals
        )

        return {
            "meal_date": selected_date,
            "meal_count": len(meals),
            "nutrition_totals": totals,
            **result,
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception:
        logger.exception(
            "Nutrition plan generation failed."
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "Unable to generate your nutrition plan. "
                "Please try again."
            )
        )
