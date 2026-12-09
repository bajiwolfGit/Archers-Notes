"""Small HTTP helper for the Robot authorization tests (standard library only)."""

import json
import os
import urllib.error
import urllib.request

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:5000/api").rstrip("/")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")
AUTH_PATH = os.environ.get("AUTH_BASE_PATH", "/auth")


def _send(method, path, body=None, cookie=None):
    headers = {"Origin": FRONTEND_URL, "Accept": "application/json"}
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if cookie:
        headers["Cookie"] = cookie

    request = urllib.request.Request(
        BACKEND_URL + path, data=data, method=method, headers=headers
    )
    try:
        response = urllib.request.urlopen(request, timeout=30)
    except urllib.error.HTTPError as error:
        # 4xx and 5xx responses still carry a status, body and headers.
        response = error

    try:
        text = response.read().decode("utf-8", "replace")
        status = response.getcode()
        set_cookies = response.headers.get_all("Set-Cookie") or []
    finally:
        response.close()

    return status, text, set_cookies


def api_request(method, path, cookie=None, body=None):
    """Call the backend. Returns (status code, response text)."""
    status, text, _ = _send(method.upper(), path, body, cookie)
    return status, text


def sign_up(name, email, password):
    """Try to create an account. Returns (status code, response text)."""
    status, text, _ = _send(
        "POST",
        AUTH_PATH + "/sign-up/email",
        {"name": name, "email": email, "password": password},
    )
    return status, text


def sign_in(email, password):
    """Sign in with email and password. Returns a Cookie header value."""
    status, text, set_cookies = _send(
        "POST",
        AUTH_PATH + "/sign-in/email",
        {"email": email, "password": password},
    )
    if status != 200:
        raise AssertionError(f"Sign-in failed for {email}: HTTP {status} {text}")

    pairs = [cookie.split(";", 1)[0] for cookie in set_cookies]
    if not pairs:
        raise AssertionError(f"Sign-in for {email} returned no session cookie")
    return "; ".join(pairs)
