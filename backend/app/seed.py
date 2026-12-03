"""Run:  python -m app.seed   (safe to run repeatedly)"""
from datetime import date

from sqlalchemy import select

from .database import Base, SessionLocal, engine
from .models import (AcademicYear, ClassSubject, Parent, SchoolClass, Section, Setting, Student, Subject, Teacher, User)
from .security import hash_password


def user(db, name, email, password, role):
    u = db.scalar(select(User).where(User.email == email))
    if not u:
        u = User(name=name, email=email, role=role, password_hash=hash_password(password))
        db.add(u)
        db.flush()
    return u


def main():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    if not db.get(Setting, 1):
        db.add(Setting(id=1, school_name="Rising Star", address="Pune, Maharashtra, India", grading_scale=[
            {"grade": "A+", "min": 90}, {"grade": "A", "min": 80}, {"grade": "B+", "min": 70},
            {"grade": "B", "min": 60}, {"grade": "C", "min": 50}, {"grade": "D", "min": 35}, {"grade": "F", "min": 0}]))
    if not db.scalar(select(AcademicYear).where(AcademicYear.name == "2026-27")):
        db.add(AcademicYear(name="2026-27", start_date=date(2026, 6, 1), end_date=date(2027, 3, 31), is_current=True))

    user(db, "Principal", "principal@risingstar.edu", "Admin@123", "SUPER_ADMIN")
    user(db, "Office Admin", "office@risingstar.edu", "Admin@123", "ADMIN")

    subjects = []
    for name, code in [("English", "ENG"), ("Mathematics", "MAT"), ("Science", "SCI"), ("Social Studies", "SST"), ("Hindi", "HIN")]:
        s = db.scalar(select(Subject).where(Subject.code == code)) or Subject(name=name, code=code)
        db.add(s)
        subjects.append(s)
    db.flush()

    teachers = []
    for i, (name, slug) in enumerate([("Anita Sharma", "anita"), ("Rahul Verma", "rahul")], start=1):
        u = user(db, name, f"{slug}@risingstar.edu", "Teacher@123", "TEACHER")
        t = db.scalar(select(Teacher).where(Teacher.user_id == u.id))
        if not t:
            t = Teacher(user_id=u.id, employee_no=f"EMP{i:04d}", qualification="B.Ed", joining_date=date(2022, 6, 1), salary=40000)
            db.add(t)
            db.flush()
        teachers.append(t)

    sections = []
    for level in range(1, 6):
        c = db.scalar(select(SchoolClass).where(SchoolClass.name == f"Class {level}")) or SchoolClass(name=f"Class {level}", level=level)
        db.add(c)
        db.flush()
        sec = db.scalar(select(Section).where(Section.class_id == c.id, Section.name == "A"))
        if not sec:
            sec = Section(name="A", class_id=c.id, class_teacher_id=teachers[level % 2].id, capacity=40)
            db.add(sec)
            db.flush()
        sections.append(sec)
        for i, s in enumerate(subjects):
            if not db.scalar(select(ClassSubject).where(ClassSubject.class_id == c.id, ClassSubject.subject_id == s.id)):
                db.add(ClassSubject(class_id=c.id, subject_id=s.id, teacher_id=teachers[i % 2].id))

    pu = user(db, "Suresh Patil", "parent@risingstar.edu", "Parent@123", "PARENT")
    parent = db.scalar(select(Parent).where(Parent.user_id == pu.id))
    if not parent:
        parent = Parent(user_id=pu.id, occupation="Engineer")
        db.add(parent)
        db.flush()

    for i, (name, slug, gender) in enumerate([("Aarav Patil", "aarav", "MALE"), ("Diya Patil", "diya", "FEMALE"), ("Kabir Singh", "kabir", "MALE")]):
        u = user(db, name, f"{slug}@risingstar.edu", "Student@123", "STUDENT")
        if not db.scalar(select(Student).where(Student.user_id == u.id)):
            sec = sections[i]
            db.add(Student(user_id=u.id, admission_no=f"RS2026{i + 1:03d}", roll_no=i + 1, gender=gender,
                           class_id=sec.class_id, section_id=sec.id, parent_id=parent.id if i < 2 else None))

    db.commit()
    db.close()
    print("✅ Seed complete")


if __name__ == "__main__":
    main()
