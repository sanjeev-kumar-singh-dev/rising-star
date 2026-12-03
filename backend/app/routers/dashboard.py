from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import get_current_user
from ..models import AcademicYear, ClassSubject, SchoolClass, Section, Student, Teacher, User
from ..responses import ok
from ..serializers import student_out

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("")
def dashboard(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Role-specific dashboard payload."""
    year = db.scalar(select(AcademicYear).where(AcademicYear.is_current.is_(True)))
    base = {"role": user.role, "academic_year": year.name if year else None}

    if user.role in ("SUPER_ADMIN", "ADMIN"):
        active = Student.status == "ACTIVE"
        per_class = db.execute(
            select(SchoolClass.name, func.count(Student.id))
            .select_from(SchoolClass).outerjoin(Student, (Student.class_id == SchoolClass.id) & active)
            .group_by(SchoolClass.id, SchoolClass.name, SchoolClass.level).order_by(SchoolClass.level)).all()
        gender = db.execute(select(Student.gender, func.count()).where(active).group_by(Student.gender)).all()
        recent = db.scalars(select(Student).options(joinedload(Student.user), joinedload(Student.school_class), joinedload(Student.section))
                            .order_by(Student.id.desc()).limit(5)).unique().all()
        return ok({**base,
                   "stats": {
                       "students": db.scalar(select(func.count()).select_from(Student).where(active)),
                       "teachers": db.scalar(select(func.count()).select_from(Teacher).join(Teacher.user).where(User.is_active.is_(True))),
                       "classes": db.scalar(select(func.count()).select_from(SchoolClass)),
                       "sections": db.scalar(select(func.count()).select_from(Section)),
                   },
                   "students_by_class": [{"class": n, "students": c} for n, c in per_class],
                   "students_by_gender": [{"gender": g or "Not set", "count": c} for g, c in gender],
                   "recent_students": [student_out(s) for s in recent]})

    if user.role == "TEACHER" and user.teacher:
        t = user.teacher
        subs = db.scalars(select(ClassSubject).where(ClassSubject.teacher_id == t.id)).all()
        return ok({**base,
                   "teaching": [{"class": cs.school_class.name, "subject": cs.subject.name} for cs in subs],
                   "class_teacher_of": [{"id": s.id, "name": f"{s.school_class.name}-{s.name}"} for s in t.sections]})

    if user.role == "STUDENT" and user.student:
        return ok({**base, "student": student_out(user.student)})

    if user.role == "PARENT" and user.parent:
        kids = db.scalars(select(Student).where(Student.parent_id == user.parent.id)).all()
        return ok({**base, "children": [student_out(k) for k in kids]})

    return ok(base)
