"""Setup and cleanup helpers for the admin Robot tests (standard library only).

They call the backend directly, so a test can start from a known state
(a reported note, a verified course) and put it back afterwards.
"""

import json
import os
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "authorization")
)
import api_client  # noqa: E402

PASSWORD = os.environ.get("TEST_PASSWORD", "CiTestPassw0rd!")


def _json(status, text, what):
    if status not in (200, 201):
        raise AssertionError(f"{what} failed: HTTP {status} {text}")
    return json.loads(text) if text else None


def _post_id(cookie, title):
    posts = _json(*api_client.api_request("GET", "/posts", cookie=cookie), "Listing posts")
    for post in posts:
        if post["header"] == title:
            return post["post_id"]
    raise AssertionError(f"No published post titled '{title}'")


def report_post_as(email, title, reason="Spam"):
    """Report the published post with this title, signed in as `email`."""
    cookie = api_client.sign_in(email, PASSWORD)
    post_id = _post_id(cookie, title)
    _json(
        *api_client.api_request(
            "POST",
            "/reports",
            cookie=cookie,
            body={"post_id": post_id, "reasons": [reason], "details": "Filed by the CI suite."},
        ),
        f"Reporting '{title}'",
    )


def set_note_status_as(admin_email, title, status):
    """Set a note to Live, Hidden or Removed through the admin API."""
    cookie = api_client.sign_in(admin_email, PASSWORD)
    notes = _json(*api_client.api_request("GET", "/admin/notes", cookie=cookie), "Listing notes")
    for note in notes:
        if note["title"] == title:
            _json(
                *api_client.api_request(
                    "PATCH",
                    f"/admin/notes/{note['id']}/status",
                    cookie=cookie,
                    body={"status": status},
                ),
                f"Setting '{title}' to {status}",
            )
            return
    raise AssertionError(f"No note titled '{title}'")


def create_course_as(admin_email, code, name, college="College of Computer Studies"):
    """Add a verified course through the admin API."""
    cookie = api_client.sign_in(admin_email, PASSWORD)
    _json(
        *api_client.api_request(
            "POST",
            "/admin/courses",
            cookie=cookie,
            body={"code": code, "name": name, "college": college},
        ),
        f"Creating {code}",
    )


def set_course_status_as(admin_email, code, status):
    """Set a course to Verified or Pending through the admin API."""
    cookie = api_client.sign_in(admin_email, PASSWORD)
    courses = _json(*api_client.api_request("GET", "/admin/courses", cookie=cookie), "Listing courses")
    for course in courses:
        if course["code"] == code:
            _json(
                *api_client.api_request(
                    "PATCH",
                    f"/admin/courses/{course['id']}/status",
                    cookie=cookie,
                    body={"status": status},
                ),
                f"Setting {code} to {status}",
            )
            return
    raise AssertionError(f"No course with code {code}")
