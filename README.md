# ⭐ Rising Star – School Management System

**React (Vite + Tailwind) frontend · Python (FastAPI + SQLAlchemy) backend**

## Quick start

### 1. Backend (Python 3.10+)
```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # Windows: copy .env.example .env
python -m app.seed                 # creates tables + demo data
uvicorn app.main:app --reload --port 8000
```
API docs (Swagger): http://localhost:8000/api/docs

### 2. Frontend (Node 18+)
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173

> Uses SQLite by default (no database setup). For MySQL/PostgreSQL, set `DATABASE_URL` in `backend/.env`
> and install the driver (`pymysql` + `cryptography`, or `psycopg2-binary`).

### 3. Tests
```bash
cd backend && pytest -q
```

## Demo logins
| Role | Email | Password |
|---|---|---|
| Principal (Super Admin) | principal@risingstar.edu | Admin@123 |
| Office Admin | office@risingstar.edu | Admin@123 |
| Teacher | anita@risingstar.edu | Teacher@123 |
| Parent | parent@risingstar.edu | Parent@123 |
| Student | aarav@risingstar.edu | Student@123 |

**Change these before using anywhere real.**

## What's built (Parts 1–2)
Auth (JWT access + rotating httpOnly refresh cookie, forgot/reset/change password), role-based access,
Students (admission with parent login, search/filter/sort/pagination, photo + documents, promote, transfer/TC, soft delete),
Teachers (salary hidden from non-admins), Classes / Sections / Subjects / class-subject-teacher mapping,
role-specific Dashboard with charts, audit log.

## Coming next
Attendance · Timetable · Exams & Results · Fees · Homework · Notices · Reports (PDF/Excel) · Settings

## Project layout
```
backend/app/   main.py · config · database · models · schemas · security · deps · routers/
frontend/src/  api/ · context/ · components/ · pages/ · hooks/
```
