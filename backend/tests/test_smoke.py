"""Run:  pytest -q      (uses a throw-away SQLite file)"""
import os

os.environ["DATABASE_URL"] = "sqlite:///./test_rising_star.db"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.seed import main as seed  # noqa: E402


@pytest.fixture(scope="module")
def client():
    seed()
    with TestClient(app) as c:
        yield c
    if os.path.exists("test_rising_star.db"):
        os.remove("test_rising_star.db")


def login(client, email, password):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['data']['access_token']}"}


def test_health(client):
    assert client.get("/api/health").json()["success"] is True


def test_login_wrong_password(client):
    r = client.post("/api/auth/login", json={"email": "office@risingstar.edu", "password": "nope"})
    assert r.status_code == 401


def test_requires_token(client):
    assert client.get("/api/students").status_code == 401


def test_student_cannot_list_students(client):
    h = login(client, "aarav@risingstar.edu", "Student@123")
    assert client.get("/api/students", headers=h).status_code == 403


def test_student_sees_only_self(client):
    h = login(client, "aarav@risingstar.edu", "Student@123")
    me = client.get("/api/auth/me", headers=h).json()["data"]["student"]["id"]
    assert client.get(f"/api/students/{me}", headers=h).status_code == 200
    other = 1 if me != 1 else 2
    assert client.get(f"/api/students/{other}", headers=h).status_code == 403


def test_admin_crud_student(client):
    h = login(client, "office@risingstar.edu", "Admin@123")
    r = client.post("/api/students", headers=h, json={
        "name": "Test Kid", "email": "kid@risingstar.edu", "class_id": 1, "section_id": 1,
        "parent": {"name": "Test Parent", "email": "tp@example.com"}})
    assert r.status_code == 201, r.text
    sid = r.json()["data"]["student"]["id"]
    assert "student_password" in r.json()["data"]["credentials"]
    assert client.put(f"/api/students/{sid}", headers=h, json={"blood_group": "O+"}).status_code == 200
    assert client.delete(f"/api/students/{sid}", headers=h).status_code == 200


def test_validation_and_mismatch(client):
    h = login(client, "office@risingstar.edu", "Admin@123")
    assert client.post("/api/students", headers=h, json={"name": "X"}).status_code == 422
    r = client.post("/api/students", headers=h, json={"name": "Wrong", "email": "w@x.com", "class_id": 1, "section_id": 5})
    assert r.status_code == 400


def test_teacher_salary_hidden(client):
    admin = login(client, "office@risingstar.edu", "Admin@123")
    teacher = login(client, "anita@risingstar.edu", "Teacher@123")
    assert "salary" in client.get("/api/teachers", headers=admin).json()["data"][0]
    rows = client.get("/api/teachers", headers=teacher).json()["data"]
    others = [t for t in rows if t["user"]["email"] != "anita@risingstar.edu"]
    assert all("salary" not in t for t in others)
