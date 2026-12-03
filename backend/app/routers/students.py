from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import ADMIN, STAFF, audit, get_current_user
from ..errors import ApiError
from ..files import DOCUMENTS, IMAGES, remove_file, save_upload
from ..models import Parent, RefreshToken, Section, Student, StudentDocument, User
from ..responses import created, ok, page_meta
from ..schemas import PromoteIn, StudentCreate, StudentUpdate, TransferIn
from ..security import hash_password
from ..serializers import student_out
from ..utils import now, temp_password

router = APIRouter(prefix="/students", tags=["Students"])

SORTS = {"name": User.name, "admission_no": Student.admission_no, "roll_no": Student.roll_no, "created_at": Student.admission_date}
LOAD = (joinedload(Student.user), joinedload(Student.school_class), joinedload(Student.section))
DETAIL = LOAD + (joinedload(Student.parent), joinedload(Student.documents))


def _ip(r: Request):
    return r.client.host if r.client else None


def _check_section(db: Session, class_id: int, section_id: int) -> Section:
    sec = db.get(Section, section_id)
    if not sec or sec.class_id != class_id:
        raise ApiError(400, "Section does not belong to the selected class")
    return sec


def _check_capacity(db: Session, sec: Section, adding: int = 1):
    current = db.scalar(select(func.count()).select_from(Student).where(Student.section_id == sec.id, Student.status == "ACTIVE"))
    if current + adding > sec.capacity:
        raise ApiError(409, f"Section {sec.name} is full (capacity {sec.capacity})")


def _next_admission_no(db: Session) -> str:
    return f"RS{now().year}{(db.scalar(select(func.max(Student.id))) or 0) + 1:04d}"


def _load(db: Session, student_id: int, detail=False) -> Student:
    s = db.scalars(select(Student).options(*(DETAIL if detail else LOAD)).where(Student.id == student_id)).unique().first()
    if not s:
        raise ApiError(404, "Student not found")
    return s


def _lock_out(db: Session, user_id: int):
    """Disable login and kill sessions (used for deactivate/transfer)."""
    db.execute(update(User).where(User.id == user_id).values(is_active=False))
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None)).values(revoked_at=now()))


@router.get("")
def list_students(
    search: str | None = None, class_id: int | None = None, section_id: int | None = None,
    status: str | None = None, gender: str | None = None,
    sort_by: str = "name", order: str = "asc",
    page: int = Query(1, ge=1), limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(STAFF),
):
    base = select(Student).join(Student.user)
    if class_id:
        base = base.where(Student.class_id == class_id)
    if section_id:
        base = base.where(Student.section_id == section_id)
    if status:
        base = base.where(Student.status == status)
    if gender:
        base = base.where(Student.gender == gender)
    if search:
        like = f"%{search.strip()}%"
        base = base.where(or_(Student.admission_no.ilike(like), User.name.ilike(like), User.email.ilike(like)))

    total = db.scalar(select(func.count()).select_from(base.subquery()))
    col = SORTS.get(sort_by, User.name)
    col = col.desc() if order == "desc" else col.asc()
    rows = db.scalars(base.options(*LOAD).order_by(col, Student.id).offset((page - 1) * limit).limit(limit)).unique().all()
    return ok([student_out(s) for s in rows], meta=page_meta(total, page, limit))


@router.post("/promote")
def promote(body: PromoteIn, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    sec = _check_section(db, body.to_class_id, body.to_section_id)
    _check_capacity(db, sec, len(body.student_ids))
    result = db.execute(
        update(Student).where(Student.id.in_(body.student_ids), Student.status == "ACTIVE")
        .values(class_id=body.to_class_id, section_id=body.to_section_id, roll_no=None))
    db.commit()
    audit(db, user, "STUDENT_PROMOTE", "Student", None, body.model_dump(), _ip(request))
    return ok({"promoted": result.rowcount}, f"{result.rowcount} student(s) promoted")


@router.post("")
def create_student(body: StudentCreate, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    email = body.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise ApiError(409, "A user with this email already exists")
    if body.admission_no and db.scalar(select(Student.id).where(Student.admission_no == body.admission_no)):
        raise ApiError(409, "Admission number already exists")
    sec = _check_section(db, body.class_id, body.section_id)
    _check_capacity(db, sec)

    password = body.password or temp_password()
    creds = {"student_email": email, "student_password": password}
    parent_id = body.parent_id

    if parent_id and not db.get(Parent, parent_id):
        raise ApiError(400, "Selected parent does not exist")
    if not parent_id and body.parent:
        p_email = body.parent.email.lower()
        existing = db.scalar(select(User).where(User.email == p_email))
        if existing:  # sibling: link to the existing parent account
            if not existing.parent:
                raise ApiError(409, "Parent email belongs to a non-parent account")
            parent_id = existing.parent.id
        else:
            p_pass = temp_password()
            pu = User(name=body.parent.name, email=p_email, phone=body.parent.phone, role="PARENT",
                      password_hash=hash_password(p_pass), parent=Parent(occupation=body.parent.occupation))
            db.add(pu)
            db.flush()
            parent_id = pu.parent.id
            creds.update(parent_email=p_email, parent_password=p_pass)

    student = Student(
        admission_no=body.admission_no or _next_admission_no(db), roll_no=body.roll_no, dob=body.dob,
        gender=body.gender, blood_group=body.blood_group, address=body.address,
        class_id=body.class_id, section_id=body.section_id, parent_id=parent_id,
        user=User(name=body.name, email=email, phone=body.phone, role="STUDENT", password_hash=hash_password(password)),
    )
    db.add(student)
    db.commit()
    audit(db, user, "STUDENT_CREATE", "Student", student.id, {"admission_no": student.admission_no}, _ip(request))
    return created({"student": student_out(_load(db, student.id, True), True), "credentials": creds},
                   "Student admitted. Share the credentials now; they will not be shown again.")


@router.get("/{student_id}")
def get_student(student_id: int, db: Session = Depends(get_db), actor: User = Depends(get_current_user)):
    s = _load(db, student_id, True)
    is_staff = actor.role in ("SUPER_ADMIN", "ADMIN", "TEACHER")
    is_self = actor.role == "STUDENT" and s.user_id == actor.id
    is_parent = actor.role == "PARENT" and s.parent is not None and s.parent.user_id == actor.id
    if not (is_staff or is_self or is_parent):
        raise ApiError(403, "You cannot view this student")
    return ok(student_out(s, True))


@router.put("/{student_id}")
def update_student(student_id: int, body: StudentUpdate, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    s = _load(db, student_id)
    data = body.model_dump(exclude_unset=True)

    class_id = data.get("class_id", s.class_id)
    section_id = data.get("section_id", s.section_id)
    if "class_id" in data or "section_id" in data:
        sec = _check_section(db, class_id, section_id)
        if section_id != s.section_id:
            _check_capacity(db, sec)

    if data.get("name"):
        s.user.name = data.pop("name")
    data.pop("name", None)
    if "phone" in data:
        s.user.phone = data.pop("phone")
    if "status" in data:
        s.user.is_active = data["status"] == "ACTIVE"
    for k, v in data.items():
        setattr(s, k, v)
    db.commit()
    audit(db, user, "STUDENT_UPDATE", "Student", s.id, ip=_ip(request))
    return ok(student_out(_load(db, s.id, True), True), "Student updated")


@router.delete("/{student_id}")
def deactivate_student(student_id: int, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    """Soft delete: keeps attendance / marks / fee history intact."""
    s = _load(db, student_id)
    s.status = "INACTIVE"
    _lock_out(db, s.user_id)
    db.commit()
    audit(db, user, "STUDENT_DEACTIVATE", "Student", s.id, ip=_ip(request))
    return ok(None, "Student deactivated")


@router.post("/{student_id}/transfer")
def transfer_student(student_id: int, body: TransferIn, request: Request, db: Session = Depends(get_db), user=Depends(ADMIN)):
    s = _load(db, student_id)
    if s.status != "ACTIVE":
        raise ApiError(400, f"Student is already {s.status}")
    s.status = "TRANSFERRED"
    _lock_out(db, s.user_id)
    db.commit()
    audit(db, user, "STUDENT_TRANSFER", "Student", s.id, {"reason": body.reason}, _ip(request))
    tc = {  # data for the Transfer Certificate (PDF comes with the Reports module)
        "admission_no": s.admission_no, "name": s.user.name, "dob": s.dob, "admission_date": s.admission_date,
        "class": s.school_class.name, "section": s.section.name,
        "leaving_date": body.date or now().date(), "reason": body.reason,
    }
    return ok(tc, "Student marked as transferred")


@router.post("/{student_id}/photo")
def upload_photo(student_id: int, photo: UploadFile = File(...), db: Session = Depends(get_db), user=Depends(ADMIN)):
    s = _load(db, student_id)
    url = save_upload(photo, IMAGES, 2)
    remove_file(s.user.avatar)
    s.user.avatar = url
    db.commit()
    return ok({"avatar": url}, "Photo updated")


@router.post("/{student_id}/documents")
def add_document(student_id: int, file: UploadFile = File(...), title: str | None = Form(None),
                 db: Session = Depends(get_db), user=Depends(ADMIN)):
    _load(db, student_id)
    url = save_upload(file, DOCUMENTS, 5)
    doc = StudentDocument(student_id=student_id, title=(title or file.filename or "Document")[:100], file_url=url)
    db.add(doc)
    db.commit()
    return created({"id": doc.id, "title": doc.title, "file_url": doc.file_url}, "Document uploaded")


@router.delete("/{student_id}/documents/{doc_id}")
def remove_document(student_id: int, doc_id: int, db: Session = Depends(get_db), user=Depends(ADMIN)):
    doc = db.scalar(select(StudentDocument).where(StudentDocument.id == doc_id, StudentDocument.student_id == student_id))
    if not doc:
        raise ApiError(404, "Document not found")
    url = doc.file_url
    db.delete(doc)
    db.commit()
    remove_file(url)
    return ok(None, "Document deleted")
