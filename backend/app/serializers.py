from .models import Student, Teacher, User


def user_brief(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "phone": u.phone, "avatar": u.avatar, "is_active": u.is_active}


def public_user(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "phone": u.phone, "role": u.role, "avatar": u.avatar}


def student_out(s: Student, detail: bool = False) -> dict:
    d = {
        "id": s.id, "admission_no": s.admission_no, "roll_no": s.roll_no, "dob": s.dob, "gender": s.gender,
        "blood_group": s.blood_group, "address": s.address, "status": s.status, "admission_date": s.admission_date,
        "class_id": s.class_id, "section_id": s.section_id, "parent_id": s.parent_id,
        "user": user_brief(s.user),
        "class": {"id": s.school_class.id, "name": s.school_class.name},
        "section": {"id": s.section.id, "name": s.section.name},
    }
    if detail:
        d["parent"] = (
            {"id": s.parent.id, "occupation": s.parent.occupation, "user": user_brief(s.parent.user)} if s.parent else None
        )
        d["documents"] = [{"id": x.id, "title": x.title, "file_url": x.file_url, "created_at": x.created_at} for x in s.documents]
    return d


def teacher_out(t: Teacher, include_salary: bool) -> dict:
    d = {
        "id": t.id, "employee_no": t.employee_no, "qualification": t.qualification,
        "joining_date": t.joining_date, "address": t.address, "user": user_brief(t.user),
    }
    if include_salary:
        d["salary"] = t.salary
    return d
