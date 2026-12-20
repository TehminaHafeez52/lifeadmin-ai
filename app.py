
import os
from datetime import date

import streamlit as st
from supabase import create_client

from ai_assistant import generate_task_plan


# ==========================================
# 1. PAGE CONFIGURATION
# ==========================================

st.set_page_config(
    page_title="LifeAdmin AI",
    page_icon="✨",
    layout="wide",
    initial_sidebar_state="expanded",
)


# ==========================================
# 2. APPLICATION STYLING
# ==========================================

st.markdown("""
<style>
    .main-header {
        font-size: 2.3rem;
        font-weight: 700;
        margin-bottom: 0;
    }

    .sub-header {
        color: #888888;
        margin-bottom: 25px;
    }

    div[data-testid="stMetric"] {
        background-color: rgba(128,128,128,0.08);
        padding: 15px;
        border-radius: 10px;
    }
</style>
""", unsafe_allow_html=True)


# ==========================================
# 3. ENVIRONMENT VARIABLES
# ==========================================

def get_setting(name):

    try:
        value = st.secrets.get(name)

        if value:
            return value

    except Exception:
        pass

    return os.getenv(name)


# ==========================================
# 4. SUPABASE CONNECTION
# ==========================================

def initialize_supabase():

    supabase_url = get_setting("SUPABASE_URL")
    supabase_key = get_setting("SUPABASE_ANON_KEY")

    if not supabase_url or not supabase_key:
        raise ValueError(
            "Supabase configuration is missing."
        )

    return create_client(
        supabase_url,
        supabase_key
    )


if "supabase_client" not in st.session_state:

    try:
        st.session_state.supabase_client = initialize_supabase()

    except Exception as e:
        st.error(f"Database connection error: {e}")
        st.stop()


supabase = st.session_state.supabase_client


# ==========================================
# 5. SESSION STATE
# ==========================================

if "user" not in st.session_state:
    st.session_state.user = None

if "page" not in st.session_state:
    st.session_state.page = "Dashboard"

if "ai_tasks" not in st.session_state:
    st.session_state.ai_tasks = []

if "ai_message" not in st.session_state:
    st.session_state.ai_message = ""


# ==========================================
# 6. APPLICATION HEADER
# ==========================================

st.markdown(
    '<p class="main-header">✨ LifeAdmin AI</p>',
    unsafe_allow_html=True
)

st.markdown(
    '<p class="sub-header">'
    'Your intelligent personal administration assistant.'
    '</p>',
    unsafe_allow_html=True
)


# ==========================================
# 7. AUTHENTICATION
# ==========================================

def authentication_page():

    login_tab, signup_tab = st.tabs([
        "Login",
        "Create Account"
    ])

    # --------------------------------------
    # LOGIN
    # --------------------------------------

    with login_tab:

        st.subheader("Welcome Back")

        with st.form("login_form"):

            email = st.text_input("Email Address")

            password = st.text_input(
                "Password",
                type="password"
            )

            submitted = st.form_submit_button(
                "Login",
                use_container_width=True
            )

            if submitted:

                if not email or not password:

                    st.warning(
                        "Please enter email and password."
                    )

                else:

                    try:

                        response = supabase.auth.sign_in_with_password({
                            "email": email,
                            "password": password
                        })

                        if response.user:

                            st.session_state.user = response.user

                            st.session_state.ai_tasks = []

                            st.session_state.ai_message = ""

                            st.success("Login successful!")

                            st.rerun()

                    except Exception as e:

                        st.error(f"Login failed: {e}")

    # --------------------------------------
    # REGISTRATION
    # --------------------------------------

    with signup_tab:

        st.subheader("Create Your Account")

        with st.form("signup_form"):

            name = st.text_input("Full Name")

            email = st.text_input("Email Address")

            password = st.text_input(
                "Password",
                type="password"
            )

            confirm_password = st.text_input(
                "Confirm Password",
                type="password"
            )

            submitted = st.form_submit_button(
                "Register",
                use_container_width=True
            )

            if submitted:

                if not name or not email or not password:

                    st.warning(
                        "Please complete all fields."
                    )

                elif password != confirm_password:

                    st.error("Passwords do not match.")

                elif len(password) < 8:

                    st.error(
                        "Password must contain at least 8 characters."
                    )

                else:

                    try:

                        response = supabase.auth.sign_up({
                            "email": email,
                            "password": password,
                            "options": {
                                "data": {
                                    "full_name": name
                                }
                            }
                        })

                        if response.session and response.user:

                            st.session_state.user = response.user

                            st.success(
                                "Account created successfully!"
                            )

                            st.rerun()

                        else:

                            st.success(
                                "Account created. Please verify your "
                                "email if confirmation is enabled, "
                                "then log in."
                            )

                    except Exception as e:

                        st.error(
                            f"Registration failed: {e}"
                        )


# ==========================================
# 8. AUTHENTICATION CHECK
# ==========================================

user = st.session_state.get("user")

if not user or not getattr(user, "id", None):

    st.session_state.user = None

    authentication_page()
    st.stop()

user_id = user.id


# ==========================================
# 9. SIDEBAR NAVIGATION
# ==========================================

with st.sidebar:

    st.title("✨ LifeAdmin AI")

    st.write("Welcome!")

    st.caption(user.email)

    st.divider()

    selected_page = st.radio(
        "Navigation",
        [
            "Dashboard",
            "My Tasks",
            "Add Task",
            "AI Assistant"
        ],
        key="navigation"
    )

    st.session_state.page = selected_page

    st.divider()

    if st.button(
        "Logout",
        use_container_width=True
    ):

        try:
            supabase.auth.sign_out()

        except Exception:
            pass

        st.session_state.user = None
        st.session_state.ai_tasks = []
        st.session_state.ai_message = ""

        st.session_state.pop("supabase_client", None)

        st.rerun()


# ==========================================
# 10. DATABASE FUNCTIONS
# ==========================================

def get_tasks():

    response = (
        supabase.table("tasks")
        .select("*")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .execute()
    )

    return response.data or []


def add_task(task):

    task_data = {
        "user_id": user_id,
        "title": task["title"],
        "description": task.get("description", ""),
        "category": task.get("category", "Other"),
        "priority": task.get("priority", "medium"),
        "due_date": task.get("due_date"),
        "status": "pending",
    }

    return (
        supabase.table("tasks")
        .insert(task_data)
        .execute()
    )


def update_task(task_id, updates):

    return (
        supabase.table("tasks")
        .update(updates)
        .eq("id", task_id)
        .eq("user_id", user_id)
        .execute()
    )


def delete_task(task_id):

    return (
        supabase.table("tasks")
        .delete()
        .eq("id", task_id)
        .eq("user_id", user_id)
        .execute()
    )


# ==========================================
# 11. DATE CONVERSION HELPER
# ==========================================

def parse_due_date(existing_date):

    """
    Convert Supabase date or timestamp into Python date.

    Supports:
    2026-12-19

    Also supports:
    2026-12-19T00:00:00+00:00
    """

    if not existing_date:
        return date.today()

    try:

        # Extract YYYY-MM-DD from date or timestamp.
        date_string = str(existing_date)[:10]

        return date.fromisoformat(date_string)

    except (ValueError, TypeError):

        return date.today()


# ==========================================
# 12. FETCH TASKS
# ==========================================

try:

    tasks = get_tasks()

except Exception as e:

    st.error(
        f"Unable to retrieve tasks: {e}"
    )

    st.stop()


# ==========================================
# 13. DASHBOARD
# ==========================================

if st.session_state.page == "Dashboard":

    st.title("Dashboard")

    st.write(
        "Your personal productivity overview."
    )

    total_tasks = len(tasks)

    completed_tasks = sum(
        1 for task in tasks
        if task.get("status") == "completed"
    )

    pending_tasks = sum(
        1 for task in tasks
        if task.get("status") == "pending"
    )

    in_progress_tasks = sum(
        1 for task in tasks
        if task.get("status") == "in_progress"
    )

    col1, col2, col3, col4 = st.columns(4)

    col1.metric(
        "Total Tasks",
        total_tasks
    )

    col2.metric(
        "Pending",
        pending_tasks
    )

    col3.metric(
        "In Progress",
        in_progress_tasks
    )

    col4.metric(
        "Completed",
        completed_tasks
    )

    st.divider()

    st.subheader("Recent Tasks")

    if not tasks:

        st.info(
            "No tasks yet. Add your first task!"
        )

    else:

        for task in tasks[:5]:

            with st.container(border=True):

                st.write(
                    f"**{task['title']}**"
                )

                st.caption(
                    f"{task.get('category', 'Other')} | "
                    f"Priority: {task.get('priority', 'medium')} | "
                    f"Status: {task.get('status', 'pending')}"
                )

                if task.get("due_date"):

                    st.write(
                        f"Deadline: {parse_due_date(task['due_date'])}"
                    )


# ==========================================
# 14. MY TASKS
# ==========================================

elif st.session_state.page == "My Tasks":

    st.title("My Tasks")

    if not tasks:

        st.info(
            "You have not added any tasks yet."
        )

    else:

        # ----------------------------------
        # FILTERS
        # ----------------------------------

        status_filter = st.selectbox(
            "Filter by status",
            [
                "All",
                "pending",
                "in_progress",
                "completed"
            ]
        )

        category_filter = st.selectbox(
            "Filter by category",
            [
                "All",
                "Personal",
                "Work",
                "Finance",
                "Health",
                "Education",
                "Other"
            ]
        )

        filtered_tasks = tasks

        if status_filter != "All":

            filtered_tasks = [
                task for task in filtered_tasks
                if task.get("status") == status_filter
            ]

        if category_filter != "All":

            filtered_tasks = [
                task for task in filtered_tasks
                if task.get("category") == category_filter
            ]

        # ----------------------------------
        # DISPLAY TASKS
        # ----------------------------------

        for task in filtered_tasks:

            with st.expander(
                task["title"]
            ):

                st.write(
                    task.get("description", "")
                )

                st.write(
                    f"Category: {task.get('category', 'Other')}"
                )

                st.write(
                    f"Priority: {task.get('priority', 'medium')}"
                )

                st.write(
                    f"Deadline: "
                    f"{parse_due_date(task['due_date']) if task.get('due_date') else 'Not specified'}"
                )

                # --------------------------
                # UPDATE STATUS
                # --------------------------

                current_status = task.get(
                    "status",
                    "pending"
                )

                status_options = [
                    "pending",
                    "in_progress",
                    "completed"
                ]

                if current_status not in status_options:
                    current_status = "pending"

                selected_status = st.selectbox(
                    "Task status",
                    status_options,
                    index=status_options.index(current_status),
                    key=f"status_{task['id']}"
                )

                if st.button(
                    "Update Status",
                    key=f"update_{task['id']}"
                ):

                    try:

                        update_task(
                            task["id"],
                            {
                                "status": selected_status
                            }
                        )

                        st.success(
                            "Task updated successfully!"
                        )

                        st.rerun()

                    except Exception as e:

                        st.error(
                            f"Update failed: {e}"
                        )

                # --------------------------
                # EDIT TASK
                # --------------------------

                with st.form(
                    f"edit_{task['id']}"
                ):

                    st.write("Edit Task")

                    new_title = st.text_input(
                        "Title",
                        value=task["title"]
                    )

                    new_description = st.text_area(
                        "Description",
                        value=task.get("description", "")
                    )

                    categories = [
                        "Personal",
                        "Work",
                        "Finance",
                        "Health",
                        "Education",
                        "Other"
                    ]

                    priorities = [
                        "low",
                        "medium",
                        "high",
                        "urgent"
                    ]

                    current_category = task.get(
                        "category",
                        "Other"
                    )

                    current_priority = task.get(
                        "priority",
                        "medium"
                    )

                    if current_category not in categories:
                        current_category = "Other"

                    if current_priority not in priorities:
                        current_priority = "medium"

                    new_category = st.selectbox(
                        "Category",
                        categories,
                        index=categories.index(current_category)
                    )

                    new_priority = st.selectbox(
                        "Priority",
                        priorities,
                        index=priorities.index(current_priority)
                    )

                    # FIXED DATE CONVERSION

                    existing_date = task.get("due_date")

                    default_due_date = parse_due_date(
                        existing_date
                    )

                    new_due_date = st.date_input(
                        "Deadline",
                        value=default_due_date
                    )

                    save_edit = st.form_submit_button(
                        "Save Changes"
                    )

                    if save_edit:

                        if not new_title.strip():

                            st.warning(
                                "Task title cannot be empty."
                            )

                        else:

                            try:

                                update_task(
                                    task["id"],
                                    {
                                        "title": new_title.strip(),
                                        "description": new_description,
                                        "category": new_category,
                                        "priority": new_priority,
                                        "due_date": new_due_date.isoformat()
                                    }
                                )

                                st.success(
                                    "Task updated successfully!"
                                )

                                st.rerun()

                            except Exception as e:

                                st.error(
                                    f"Edit failed: {e}"
                                )

                # --------------------------
                # DELETE TASK
                # --------------------------

                if st.button(
                    "Delete Task",
                    key=f"delete_{task['id']}"
                ):

                    try:

                        delete_task(
                            task["id"]
                        )

                        st.success(
                            "Task deleted successfully!"
                        )

                        st.rerun()

                    except Exception as e:

                        st.error(
                            f"Delete failed: {e}"
                        )


# ==========================================
# 15. ADD TASK
# ==========================================

elif st.session_state.page == "Add Task":

    st.title("Add a New Task")

    with st.form("add_task_form"):

        title = st.text_input(
            "Task Title"
        )

        description = st.text_area(
            "Description"
        )

        category = st.selectbox(
            "Category",
            [
                "Personal",
                "Work",
                "Finance",
                "Health",
                "Education",
                "Other"
            ]
        )

        priority = st.selectbox(
            "Priority",
            [
                "low",
                "medium",
                "high",
                "urgent"
            ],
            index=1
        )

        has_deadline = st.checkbox(
            "Set a deadline"
        )

        due_date = None

        if has_deadline:

            due_date = st.date_input(
                "Deadline",
                value=date.today()
            )

        submitted = st.form_submit_button(
            "Save Task",
            use_container_width=True
        )

        if submitted:

            if not title.strip():

                st.warning(
                    "Please enter a task title."
                )

            else:

                task_data = {
                    "title": title.strip(),
                    "description": description,
                    "category": category,
                    "priority": priority,
                    "due_date": (
                        due_date.isoformat()
                        if due_date
                        else None
                    )
                }

                try:

                    add_task(task_data)

                    st.success(
                        "Task saved successfully!"
                    )

                    st.rerun()

                except Exception as e:

                    st.error(
                        f"Unable to save task: {e}"
                    )


# ==========================================
# 16. AI ASSISTANT
# ==========================================

elif st.session_state.page == "AI Assistant":

    st.title("AI Personal Assistant")

    st.write(
        "Describe your responsibilities, plans, reminders "
        "or upcoming activities in natural language."
    )

    st.info(
        "Example: I need to pay my electricity bill tomorrow, "
        "prepare a presentation next Monday and book a dentist appointment."
    )

    user_message = st.text_area(
        "What would you like me to organize?",
        height=150,
        placeholder="Tell LifeAdmin AI what you need to do..."
    )

    if st.button(
        "Generate My Tasks ✨",
        use_container_width=True
    ):

        if not user_message.strip():

            st.warning(
                "Please enter your instructions."
            )

        else:

            try:

                with st.spinner(
                    "LifeAdmin AI is organizing your tasks..."
                ):

                    result = generate_task_plan(
                        user_message
                    )

                st.session_state.ai_tasks = result["tasks"]

                st.session_state.ai_message = result["assistant_message"]

                st.rerun()

            except Exception as e:

                st.error(
                    f"AI assistant error: {e}"
                )

    # --------------------------------------
    # AI-GENERATED TASK REVIEW
    # --------------------------------------

    if st.session_state.ai_tasks:

        st.divider()

        st.subheader(
            "AI-Generated Task Suggestions"
        )

        st.write(
            st.session_state.ai_message
        )

        approved_tasks = []

        for index, task in enumerate(
            st.session_state.ai_tasks
        ):

            with st.container(border=True):

                st.write(
                    f"**{index + 1}. {task['title']}**"
                )

                st.write(
                    task["description"]
                )

                st.caption(
                    f"Category: {task['category']} | "
                    f"Priority: {task['priority']} | "
                    f"Deadline: {task['due_date'] or 'Not specified'}"
                )

                approved = st.checkbox(
                    "Approve this task",
                    value=True,
                    key=f"approve_ai_{index}"
                )

                if approved:

                    approved_tasks.append(task)

        col1, col2 = st.columns(2)

        # ----------------------------------
        # SAVE APPROVED TASKS
        # ----------------------------------

        with col1:

            if st.button(
                "Save Approved Tasks",
                use_container_width=True
            ):

                if not approved_tasks:

                    st.warning(
                        "Please approve at least one task."
                    )

                else:

                    try:

                        for task in approved_tasks:

                            add_task(task)

                        st.success(
                            f"{len(approved_tasks)} tasks saved successfully!"
                        )

                        st.session_state.ai_tasks = []

                        st.session_state.ai_message = ""

                        st.rerun()

                    except Exception as e:

                        st.error(
                            f"Unable to save tasks: {e}"
                        )

        # ----------------------------------
        # DISCARD SUGGESTIONS
        # ----------------------------------

        with col2:

            if st.button(
                "Discard Suggestions",
                use_container_width=True
            ):

                st.session_state.ai_tasks = []

                st.session_state.ai_message = ""

                st.rerun()


# ==========================================
# 17. FOOTER
# ==========================================

st.divider()

st.caption(
    "LifeAdmin AI | Organize your life intelligently."
)
