import re
from datetime import date as Date
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

Gender = Literal["MALE", "FEMALE", "OTHER"]
StudentStatus = Literal["ACTIVE", "TRANSFERRED", "PASSED_OUT", "INACTIVE"]


def _strong(p: str) -> str:
    if len(p) < 8:
        raise ValueError("Password must be at least 8 characters")
    if not re.search(r"[A-Za-z]", p) or not re.search(r"\d", p):
        raise ValueError("Password must contain a letter and a number")
    return p


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)

    @field_validator("email")
    @classmethod
    def lower(cls, v):
        return v.lower()


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str = Field(min_length=10)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def strong(cls, v):
        return _strong(v)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def strong(cls, v):
        return _strong(v)


# ───────── Students ─────────


class ParentIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: Optional[str] = Field(default=None, max_length=20)
    occupation: Optional[str] = Field(default=None, max_length=100)


class StudentBase(BaseModel):
    phone: Optional[str] = Field(default=None, max_length=20)
    roll_no: Optional[int] = Field(default=None, gt=0)
    dob: Optional[Date] = None
    gender: Optional[Gender] = None
    blood_group: Optional[str] = Field(default=None, max_length=5)
    address: Optional[str] = Field(default=None, max_length=255)
    parent_id: Optional[int] = None


class StudentCreate(StudentBase):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: Optional[str] = Field(default=None, min_length=8)
    admission_no: Optional[str] = Field(default=None, min_length=3, max_length=30)
    class_id: int = Field(gt=0)
    section_id: int = Field(gt=0)
    parent: Optional[ParentIn] = None  # create (or link by email) a parent in one step


class StudentUpdate(StudentBase):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    class_id: Optional[int] = Field(default=None, gt=0)
    section_id: Optional[int] = Field(default=None, gt=0)
    status: Optional[StudentStatus] = None


class PromoteIn(BaseModel):
    student_ids: list[int] = Field(min_length=1)
    to_class_id: int = Field(gt=0)
    to_section_id: int = Field(gt=0)


class TransferIn(BaseModel):
    reason: str = Field(min_length=3, max_length=255)
    date: Optional[Date] = None


# ───────── Teachers ─────────


class TeacherBase(BaseModel):
    phone: Optional[str] = Field(default=None, max_length=20)
    qualification: Optional[str] = Field(default=None, max_length=150)
    joining_date: Optional[Date] = None
    salary: Optional[float] = Field(default=None, ge=0)
    address: Optional[str] = Field(default=None, max_length=255)


class TeacherCreate(TeacherBase):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: Optional[str] = Field(default=None, min_length=8)
    employee_no: Optional[str] = Field(default=None, min_length=3, max_length=30)


class TeacherUpdate(TeacherBase):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)


# ───────── Academics ─────────


class ClassIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    level: int = Field(ge=0, le=20)


class ClassUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=50)
    level: Optional[int] = Field(default=None, ge=0, le=20)


class SectionIn(BaseModel):
    name: str = Field(min_length=1, max_length=10)
    class_id: int = Field(gt=0)
    class_teacher_id: Optional[int] = None
    capacity: int = Field(default=40, ge=1, le=200)

    @field_validator("name")
    @classmethod
    def upper(cls, v):
        return v.strip().upper()


class SectionUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=10)
    class_teacher_id: Optional[int] = None
    capacity: Optional[int] = Field(default=None, ge=1, le=200)

    @field_validator("name")
    @classmethod
    def upper(cls, v):
        return v.strip().upper() if v else v


class SubjectIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    code: str = Field(min_length=2, max_length=10)

    @field_validator("code")
    @classmethod
    def upper(cls, v):
        return v.strip().upper()


class SubjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    code: Optional[str] = Field(default=None, min_length=2, max_length=10)

    @field_validator("code")
    @classmethod
    def upper(cls, v):
        return v.strip().upper() if v else v


class AssignSubjectIn(BaseModel):
    subject_id: int = Field(gt=0)
    teacher_id: Optional[int] = None
