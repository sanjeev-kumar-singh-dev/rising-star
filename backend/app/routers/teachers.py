from fastapi import APIRouter, Depends, File, Query, Request, UploadFile
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import ADMIN, STAFF, audit
from ..errors import ApiError
from ..files import IMAGES, remove_file, save_upload
from ..models import ClassSubject, RefreshToken, Section, Teacher, User
from ..responses import created, ok, page_meta
from ..schemas import TeacherCreate, TeacherUpdate
from ..security import hash_password
from ..serializers import teacher_out
from ..utils import now, temp_password

router = APIRouter(prefix="/teachers", tags=["Teachers"])
SORTS = {"name": User.name, "employee_no": Teacher.employee_no, "joining_date": Teacher.joining_date}


def _ip(r: Request):
    return r.client.host if r.client else None


def _can_see_salary(actor: User, t: Teacher) -> bool:
    return actor.role in ("SUPER_ADMIN", "ADMIN") or t.user_id == actor.id


def _load(db: Session, teacher_id: int) -> Teacher:
    t = db.scalars(select(Teacher).options(joinedload(Teacher.user)).where(Teacher.id == teacher_id)).first()
    if not t:
        raise ApiError(404, "Teacher not found")
    return t


@router.get("")
def list_teachers(search: str | None = None, sort_by: str = "name", order: str = "asc",
                  page: int = Query(1, ge=1), limit: int = Query(10, ge=1, le=100),
                  db: Session = Depends(get_db), actor: User = Depends(STAFF)):
    base = select(Teacher).join(Teacher.user)
    if search:
        like = f"%{search.strip()}%"
        base = base.where(or_(Teacher.employee_no.ilike(like), User.name.ilike(like), User.email.ilike(like)))
    total = db.scalar(select(func.count()).select_from(base.subquery()))
    col = SORTS.get(sort_by, User.name)
    col = col.desc() if order == "desc" else col.asc()
    rows = db.scalars(base.options(joinedload(Teacher.user)).order_by(col, Teacher.id)
                      .offset((page - 1) * limit).limit(limit)).unique().all()
    return ok([teacher_out(t, _can_see_salary(actor, t)) for t in rows], meta=page_meta(total, page, limit))


@router.get("/{teacher_id}")
def get_teacher(teacher_id: int, db: Session = Depends(get_db), actor: User = Depends(STAFF)):
    t = _load(db, teacher_id)
    data = teacher_out(t, _can_see_salary(actor, t))
    subjects = db.scalars(select(ClassSubject).where(ClassSubject.teacher_id == t.id)).all()
    data["subjects"] = [{"class": cs.school_class.name, "subject": cs.subject.name} for cs in subjects]
    data["class_teacher_of"] = [{"id": s.id, "name": f"{s.school_class.name}-{s.name}"} for s in t.sections]
    return ok(data)


@router.post("")
def create_teacher(body: TeacherCreate, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    email = body.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise ApiError(409, "A user with this email already exists")
    if body.employee_no and db.scalar(select(Teacher.id).where(Teacher.employee_no == body.employee_no)):
        raise ApiError(409, "Employee number already exists")
    password = body.password or temp_password()
    emp = body.employee_no or f"EMP{(db.scalar(select(func.max(Teacher.id))) or 0) + 1:04d}"
    t = Teacher(employee_no=emp, qualification=body.qualification, joining_date=body.joining_date,
                salary=body.salary, address=body.address,
                user=User(name=body.name, email=email, phone=body.phone, role="TEACHER", password_hash=hash_password(password)))
    db.add(t)
    db.commit()
    audit(db, user, "TEACHER_CREATE", "Teacher", t.id, ip=_ip(request))
    return created({"teacher": teacher_out(_load(db, t.id), True), "credentials": {"email": email, "password": password}},
                   "Teacher added. Share the credentials now; they will not be shown again.")


@router.put("/{teacher_id}")
def update_teacher(teacher_id: int, body: TeacherUpdate, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    t = _load(db, teacher_id)
    data = body.model_dump(exclude_unset=True)
    if data.get("name"):
        t.user.name = data.pop("name")
    data.pop("name", None)
    if "phone" in data:
        t.user.phone = data.pop("phone")
    for k, v in data.items():
        setattr(t, k, v)
    db.commit()
    audit(db, user, "TEACHER_UPDATE", "Teacher", t.id, ip=_ip(request))
    return ok(teacher_out(_load(db, t.id), True), "Teacher updated")


@router.delete("/{teacher_id}")
def deactivate_teacher(teacher_id: int, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    t = _load(db, teacher_id)
    db.execute(update(User).where(User.id == t.user_id).values(is_active=False))
    db.execute(update(RefreshToken).where(RefreshToken.user_id == t.user_id, RefreshToken.revoked_at.is_(None)).values(revoked_at=now()))
    db.execute(update(Section).where(Section.class_teacher_id == t.id).values(class_teacher_id=None))
    db.commit()
    audit(db, user, "TEACHER_DEACTIVATE", "Teacher", t.id, ip=_ip(request))
    return ok(None, "Teacher deactivated")


@router.post("/{teacher_id}/photo")
def upload_photo(teacher_id: int, photo: UploadFile = File(...), db: Session = Depends(get_db), user=Depends(ADMIN)):
    t = _load(db, teacher_id)
    url = save_upload(photo, IMAGES, 2)
    remove_file(t.user.avatar)
    t.user.avatar = url
    db.commit()
    return ok({"avatar": url}, "Photo updated")
