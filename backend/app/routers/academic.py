from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import ADMIN, audit, get_current_user
from ..errors import ApiError
from ..models import ClassSubject, SchoolClass, Section, Student, Subject, Teacher
from ..responses import created, ok
from ..schemas import AssignSubjectIn, ClassIn, ClassUpdate, SectionIn, SectionUpdate, SubjectIn, SubjectUpdate

# Everyone logged in can read; only ADMIN (and SUPER_ADMIN) can write.
router = APIRouter(tags=["Classes, Sections, Subjects"], dependencies=[Depends(get_current_user)])


def _ip(r: Request):
    return r.client.host if r.client else None


def _teacher_name(t: Teacher | None):
    return t.user.name if t else None


def _section_counts(db: Session) -> dict[int, int]:
    rows = db.execute(select(Student.section_id, func.count()).where(Student.status == "ACTIVE").group_by(Student.section_id)).all()
    return {sid: n for sid, n in rows}


def _section_out(sec: Section, counts: dict[int, int]) -> dict:
    return {"id": sec.id, "name": sec.name, "class_id": sec.class_id, "capacity": sec.capacity,
            "class_teacher_id": sec.class_teacher_id, "class_teacher": _teacher_name(sec.class_teacher),
            "students": counts.get(sec.id, 0)}


def _class_out(c: SchoolClass, counts: dict[int, int], detail=False) -> dict:
    secs = [_section_out(s, counts) for s in c.sections]
    d = {"id": c.id, "name": c.name, "level": c.level, "sections": secs, "students": sum(s["students"] for s in secs)}
    if detail:
        d["subjects"] = [{"subject_id": cs.subject_id, "name": cs.subject.name, "code": cs.subject.code,
                          "teacher_id": cs.teacher_id, "teacher": _teacher_name(cs.teacher)} for cs in c.class_subjects]
    return d


def _assert_teacher(db: Session, teacher_id: int | None):
    if teacher_id and not db.get(Teacher, teacher_id):
        raise ApiError(400, "Selected teacher does not exist")


# ───────── Classes ─────────
@router.get("/classes")
def list_classes(db: Session = Depends(get_db)):
    classes = db.scalars(select(SchoolClass).options(joinedload(SchoolClass.sections).joinedload(Section.class_teacher).joinedload(Teacher.user))
                         .order_by(SchoolClass.level, SchoolClass.id)).unique().all()
    counts = _section_counts(db)
    return ok([_class_out(c, counts) for c in classes])


@router.get("/classes/{class_id}")
def get_class(class_id: int, db: Session = Depends(get_db)):
    c = db.get(SchoolClass, class_id)
    if not c:
        raise ApiError(404, "Class not found")
    return ok(_class_out(c, _section_counts(db), detail=True))


@router.post("/classes")
def create_class(body: ClassIn, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    if db.scalar(select(SchoolClass.id).where(SchoolClass.name == body.name)):
        raise ApiError(409, "A class with this name already exists")
    c = SchoolClass(name=body.name, level=body.level)
    db.add(c)
    db.commit()
    audit(db, user, "CLASS_CREATE", "Class", c.id, ip=_ip(request))
    return created(_class_out(c, {}), "Class created")


@router.put("/classes/{class_id}")
def update_class(class_id: int, body: ClassUpdate, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    c = db.get(SchoolClass, class_id)
    if not c:
        raise ApiError(404, "Class not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    db.commit()
    audit(db, user, "CLASS_UPDATE", "Class", c.id, ip=_ip(request))
    return ok(_class_out(c, _section_counts(db)), "Class updated")


@router.delete("/classes/{class_id}")
def delete_class(class_id: int, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    c = db.get(SchoolClass, class_id)
    if not c:
        raise ApiError(404, "Class not found")
    n = db.scalar(select(func.count()).select_from(Student).where(Student.class_id == class_id))
    if n:
        raise ApiError(409, f"Cannot delete: {n} student(s) belong to this class")
    db.delete(c)
    db.commit()
    audit(db, user, "CLASS_DELETE", "Class", class_id, ip=_ip(request))
    return ok(None, "Class deleted")


# ───────── Class ↔ Subject ↔ Teacher mapping ─────────
@router.post("/classes/{class_id}/subjects")
def assign_subject(class_id: int, body: AssignSubjectIn, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    if not db.get(SchoolClass, class_id):
        raise ApiError(404, "Class not found")
    if not db.get(Subject, body.subject_id):
        raise ApiError(400, "Selected subject does not exist")
    _assert_teacher(db, body.teacher_id)
    cs = db.scalar(select(ClassSubject).where(ClassSubject.class_id == class_id, ClassSubject.subject_id == body.subject_id))
    if cs:  # re-assigning the same subject just changes the teacher
        cs.teacher_id = body.teacher_id
    else:
        cs = ClassSubject(class_id=class_id, subject_id=body.subject_id, teacher_id=body.teacher_id)
        db.add(cs)
    db.commit()
    db.refresh(cs)
    audit(db, user, "CLASS_SUBJECT_ASSIGN", "Class", class_id, ip=_ip(request))
    return ok({"subject_id": cs.subject_id, "name": cs.subject.name, "teacher_id": cs.teacher_id,
               "teacher": _teacher_name(cs.teacher)}, "Subject assigned")


@router.delete("/classes/{class_id}/subjects/{subject_id}")
def unassign_subject(class_id: int, subject_id: int, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    cs = db.scalar(select(ClassSubject).where(ClassSubject.class_id == class_id, ClassSubject.subject_id == subject_id))
    if not cs:
        raise ApiError(404, "This subject is not assigned to the class")
    db.delete(cs)
    db.commit()
    audit(db, user, "CLASS_SUBJECT_UNASSIGN", "Class", class_id, ip=_ip(request))
    return ok(None, "Subject removed from class")


# ───────── Sections ─────────
@router.get("/sections")
def list_sections(class_id: int | None = Query(None), db: Session = Depends(get_db)):
    q = select(Section).options(joinedload(Section.class_teacher).joinedload(Teacher.user), joinedload(Section.school_class))
    if class_id:
        q = q.where(Section.class_id == class_id)
    rows = db.scalars(q.order_by(Section.class_id, Section.name)).unique().all()
    counts = _section_counts(db)
    return ok([{**_section_out(s, counts), "class": {"id": s.school_class.id, "name": s.school_class.name}} for s in rows])


@router.post("/sections")
def create_section(body: SectionIn, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    if not db.get(SchoolClass, body.class_id):
        raise ApiError(400, "Selected class does not exist")
    if db.scalar(select(Section.id).where(Section.class_id == body.class_id, Section.name == body.name)):
        raise ApiError(409, f"Section {body.name} already exists in this class")
    _assert_teacher(db, body.class_teacher_id)
    s = Section(**body.model_dump())
    db.add(s)
    db.commit()
    audit(db, user, "SECTION_CREATE", "Section", s.id, ip=_ip(request))
    return created(_section_out(s, {}), "Section created")


@router.put("/sections/{section_id}")
def update_section(section_id: int, body: SectionUpdate, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    s = db.get(Section, section_id)
    if not s:
        raise ApiError(404, "Section not found")
    data = body.model_dump(exclude_unset=True)
    if data.get("class_teacher_id"):
        _assert_teacher(db, data["class_teacher_id"])
    for k, v in data.items():
        setattr(s, k, v)
    db.commit()
    audit(db, user, "SECTION_UPDATE", "Section", s.id, ip=_ip(request))
    return ok(_section_out(s, _section_counts(db)), "Section updated")


@router.delete("/sections/{section_id}")
def delete_section(section_id: int, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    s = db.get(Section, section_id)
    if not s:
        raise ApiError(404, "Section not found")
    n = db.scalar(select(func.count()).select_from(Student).where(Student.section_id == section_id))
    if n:
        raise ApiError(409, f"Cannot delete: {n} student(s) are in this section")
    db.delete(s)
    db.commit()
    audit(db, user, "SECTION_DELETE", "Section", section_id, ip=_ip(request))
    return ok(None, "Section deleted")


# ───────── Subjects ─────────
@router.get("/subjects")
def list_subjects(db: Session = Depends(get_db)):
    rows = db.scalars(select(Subject).order_by(Subject.name)).all()
    return ok([{"id": s.id, "name": s.name, "code": s.code} for s in rows])


@router.post("/subjects")
def create_subject(body: SubjectIn, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    if db.scalar(select(Subject.id).where(Subject.code == body.code)):
        raise ApiError(409, "Subject code already exists")
    s = Subject(name=body.name, code=body.code)
    db.add(s)
    db.commit()
    audit(db, user, "SUBJECT_CREATE", "Subject", s.id, ip=_ip(request))
    return created({"id": s.id, "name": s.name, "code": s.code}, "Subject created")


@router.put("/subjects/{subject_id}")
def update_subject(subject_id: int, body: SubjectUpdate, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    s = db.get(Subject, subject_id)
    if not s:
        raise ApiError(404, "Subject not found")
    data = body.model_dump(exclude_unset=True)
    if data.get("code") and data["code"] != s.code and db.scalar(select(Subject.id).where(Subject.code == data["code"])):
        raise ApiError(409, "Subject code already exists")
    for k, v in data.items():
        setattr(s, k, v)
    db.commit()
    audit(db, user, "SUBJECT_UPDATE", "Subject", s.id, ip=_ip(request))
    return ok({"id": s.id, "name": s.name, "code": s.code}, "Subject updated")


@router.delete("/subjects/{subject_id}")
def delete_subject(subject_id: int, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    s = db.get(Subject, subject_id)
    if not s:
        raise ApiError(404, "Subject not found")
    used = db.scalar(select(func.count()).select_from(ClassSubject).where(ClassSubject.subject_id == subject_id))
    if used:
        raise ApiError(409, "Cannot delete: subject is assigned to classes. Unassign it first.")
    db.delete(s)
    db.commit()
    audit(db, user, "SUBJECT_DELETE", "Subject", subject_id, ip=_ip(request))
    return ok(None, "Subject deleted")
