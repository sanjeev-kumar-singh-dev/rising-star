from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from ..config import settings
from ..database import get_db
from ..deps import audit, get_current_user, strict_limit
from ..errors import ApiError
from ..models import Parent, PasswordReset, RefreshToken, Student, User
from ..responses import ok
from ..schemas import ChangePasswordIn, ForgotIn, LoginIn, ResetIn
from ..security import create_access_token, hash_password, hash_token, opaque_token, verify_password
from ..serializers import public_user, student_out
from ..utils import now

router = APIRouter(prefix="/auth", tags=["Auth"])
COOKIE = "rs_refresh"


def _issue(db: Session, user: User, request: Request):
    """Access token (JWT) + stored (hashed) refresh token delivered via httpOnly cookie."""
    raw = opaque_token()
    db.add(RefreshToken(
        user_id=user.id, token_hash=hash_token(raw),
        expires_at=now() + timedelta(days=settings.REFRESH_TTL_DAYS),
        user_agent=(request.headers.get("user-agent") or "")[:250],
        ip=request.client.host if request.client else None,
    ))
    db.commit()
    resp = ok({"user": public_user(user), "access_token": create_access_token(user)}, "Success")
    resp.set_cookie(COOKIE, raw, httponly=True, secure=settings.IS_PROD,
                    samesite="strict" if settings.IS_PROD else "lax",
                    path="/api/auth", max_age=settings.REFRESH_TTL_DAYS * 86400)
    return resp


def _revoke_all(db: Session, user_id: int):
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
               .values(revoked_at=now()))


@router.post("/login", dependencies=[Depends(strict_limit)])
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email))
    # Same message for unknown email / wrong password (prevents user enumeration)
    if not user or not verify_password(body.password, user.password_hash):
        raise ApiError(401, "Invalid email or password")
    if not user.is_active:
        raise ApiError(403, "Your account has been disabled. Contact the school office.")
    user.last_login_at = now()
    resp = _issue(db, user, request)
    audit(db, user, "LOGIN", "User", user.id, ip=request.client.host if request.client else None)
    return resp


@router.post("/refresh")
def refresh(request: Request, db: Session = Depends(get_db)):
    """Rotates the refresh token; a reused (stolen) token revokes every session of that user."""
    raw = request.cookies.get(COOKIE)
    if not raw:
        raise ApiError(401, "Refresh token missing")
    rec = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw)))
    if not rec:
        raise ApiError(401, "Invalid refresh token")
    if rec.revoked_at:
        # 10s grace window: two browser tabs refreshing at the same moment is not an attack
        if (now() - rec.revoked_at).total_seconds() > 10:
            _revoke_all(db, rec.user_id)
            db.commit()
        raise ApiError(401, "Session expired. Please log in again.")
    if rec.expires_at < now() or not rec.user.is_active:
        raise ApiError(401, "Session expired. Please log in again.")
    rec.revoked_at = now()
    return _issue(db, rec.user, request)


@router.post("/logout")
def logout(request: Request, db: Session = Depends(get_db)):
    raw = request.cookies.get(COOKIE)
    if raw:
        db.execute(update(RefreshToken).where(RefreshToken.token_hash == hash_token(raw), RefreshToken.revoked_at.is_(None))
                   .values(revoked_at=now()))
        db.commit()
    resp = ok(None, "Logged out")
    resp.delete_cookie(COOKIE, path="/api/auth")
    return resp


@router.post("/forgot-password", dependencies=[Depends(strict_limit)])
def forgot_password(body: ForgotIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user and user.is_active:
        token = opaque_token()
        db.add(PasswordReset(user_id=user.id, token_hash=hash_token(token), expires_at=now() + timedelta(hours=1)))
        db.commit()
        link = f"{settings.CLIENT_URL}/reset-password?token={token}"
        # Replace with real email (SMTP / SendGrid / SES) in production
        print(f"\n[MAIL] To: {user.email}\nSubject: Rising Star password reset\nLink (valid 1h): {link}\n")
    return ok(None, "If that email exists, a reset link has been sent")  # same answer either way


@router.post("/reset-password", dependencies=[Depends(strict_limit)])
def reset_password(body: ResetIn, db: Session = Depends(get_db)):
    rec = db.scalar(select(PasswordReset).where(PasswordReset.token_hash == hash_token(body.token)))
    if not rec or rec.used_at or rec.expires_at < now():
        raise ApiError(400, "Reset link is invalid or has expired")
    user = db.get(User, rec.user_id)
    user.password_hash = hash_password(body.new_password)
    rec.used_at = now()
    _revoke_all(db, user.id)  # log out everywhere
    db.commit()
    audit(db, user, "PASSWORD_RESET", "User", user.id)
    return ok(None, "Password has been reset. You can now log in.")


@router.post("/change-password")
def change_password(body: ChangePasswordIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise ApiError(400, "Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    _revoke_all(db, user.id)
    db.commit()
    audit(db, user, "PASSWORD_CHANGE", "User", user.id, ip=request.client.host if request.client else None)
    resp = ok(None, "Password changed. Please log in again.")
    resp.delete_cookie(COOKIE, path="/api/auth")
    return resp


@router.get("/me")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = public_user(user)
    if user.role == "STUDENT" and user.student:
        data["student"] = student_out(user.student)
    if user.role == "TEACHER" and user.teacher:
        t = user.teacher
        data["teacher"] = {"id": t.id, "employee_no": t.employee_no, "qualification": t.qualification}
    if user.role == "PARENT" and user.parent:
        kids = db.scalars(select(Student).where(Student.parent_id == user.parent.id)).all()
        data["children"] = [student_out(k) for k in kids]
    return ok(data)
