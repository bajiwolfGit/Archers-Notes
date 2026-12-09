"""Creates the sample posts the UI tests search for. Safe to run more than once."""

import json
import os
import sys
import time

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "authorization")
)
import api_client  # noqa: E402

PASSWORD = os.environ.get("TEST_PASSWORD", "CiTestPassw0rd!")
STUDENT_ONE = "student1@dlsu.edu.ph"
STUDENT_TWO = "student2@dlsu.edu.ph"

SAMPLE_POSTS = [
    (STUDENT_ONE, "STALGCM", "Midterms Reviewer", "Covers finite automata and regular expressions."),
    (STUDENT_ONE, "CSARCH2", "Computer Architecture Reviewer", "Pipelining and cache basics."),
    (STUDENT_ONE, "CS1130", "Intro to Computing Reviewer", "Number systems and basic logic gates."),
    (STUDENT_TWO, "STSWENG", "Software Engineering Project Guidelines", "Scrum roles and sprint planning."),
    (STUDENT_TWO, "CSARCH2", "Assembly Lab Notes", "Registers and addressing modes."),
    (STUDENT_TWO, "DATA103", "Advanced Database Midterm Reviewer", "Covers transaction isolation levels and indexing."),
]


def _json(status, text, what):
    if status not in (200, 201):
        raise AssertionError(f"{what} failed: HTTP {status} {text}")
    return json.loads(text)


def _course_id(cookie, code):
    courses = _json(*api_client.api_request("GET", "/courses/verified", cookie=cookie), "Listing courses")
    for course in courses:
        if course["code"] == code:
            return course["course_id"]
    raise AssertionError(f"Course {code} is missing. Run seed/courses.sql first.")


def create_post_as(email, course_code, title, body="Written by the CI suite.", status="published"):
    """Create a post as the given test student. Returns the new post id."""
    cookie = api_client.sign_in(email, PASSWORD)
    payload = {
        "header": title,
        "course_id": _course_id(cookie, course_code),
        "body": body,
        "status": status,
    }
    post = _json(*api_client.api_request("POST", "/posts", cookie=cookie, body=payload), f"Creating '{title}'")
    if post.get("status") != status:
        raise AssertionError(f"'{title}' was saved as {post.get('status')}, expected {status}")
    return post["post_id"]


def create_unique_post(email, label, course_code="STALGCM"):
    """Create a published post with a one-off title and return that title."""
    title = f"{label} {time.time_ns()}"
    create_post_as(email, course_code, title)
    return title


def main():
    cookie = api_client.sign_in(STUDENT_ONE, PASSWORD)
    existing = {p["header"] for p in _json(*api_client.api_request("GET", "/posts", cookie=cookie), "Listing posts")}
    for email, code, title, body in SAMPLE_POSTS:
        if title in existing:
            print(f"already there: {title}")
            continue
        create_post_as(email, code, title, body)
        print(f"created: {title}")


if __name__ == "__main__":
    main()
