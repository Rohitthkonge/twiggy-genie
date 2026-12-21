import os
import uuid
import secrets
import jwt

from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from pwdlib import PasswordHash
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.database import get_db
from backend.models import User


router = APIRouter(prefix="/api")

SECRET = os.environ["JWT_SECRET"]
ALGORITHM = "HS256"
EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))

password_hasher = PasswordHash.recommended()
security = HTTPBearer()

Diet = Literal["veg", "jain", "eggetarian", "nonveg"]

City = Literal[
    "Bengaluru", "Mumbai", "Delhi",
    "Hyderabad", "Chennai", "Pune"
]


class Profile(BaseModel):
    city: City
    diet: Diet = "nonveg"
    allergens: list[str] = Field(default_factory=list)
    budget: int = Field(default=500, gt=0)
    address: str = ""
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


class Signup(Profile):
    name: str = Field(min_length=1)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class Login(BaseModel):
    email: EmailStr
    password: str


def create_token(user_id):
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc)
        + timedelta(minutes=EXPIRE_MINUTES)
    }

    return jwt.encode(payload, SECRET, algorithm=ALGORITHM)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "exp"]}
        )

        user = db.get(User, payload["sub"])

        if not user:
            raise HTTPException(401, "User not found")

        return user

    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid or expired token")


def profile_data(user):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "city": user.city,
        "address": user.address,
        "diet": user.diet,
        "allergens": user.allergens,
        "budget": user.budget,
        "lat": user.lat,
        "lng": user.lng
    }


@router.post("/auth/signup", status_code=201)
def signup(data: Signup, db: Session = Depends(get_db)):

    email = data.email.lower()

    existing = db.query(User).filter(
        User.email == email
    ).first()

    if existing:
        raise HTTPException(409, "Email already registered")

    user = User(
        email=email,
        password_hash=password_hasher.hash(data.password),
        **data.model_dump(exclude={"email", "password"})
    )

    db.add(user)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email already registered")

    db.refresh(user)

    return {
        "message": "Registration successful",
        "token": create_token(user.id),
        "user": profile_data(user)
    }


@router.post("/auth/login")
def login(data: Login, db: Session = Depends(get_db)):

    user = db.query(User).filter(
        User.email == data.email.lower()
    ).first()

    if not user or not password_hasher.verify(
        data.password, user.password_hash
    ):
        raise HTTPException(401, "Invalid email or password")

    return {
        "message": "Login successful",
        "token": create_token(user.id)
    }


@router.get("/auth/me")
def get_profile(user: User = Depends(get_current_user)):
    return profile_data(user)


@router.put("/auth/profile")
def update_profile(
    data: Profile,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    for key, value in data.model_dump().items():
        setattr(user, key, value)

    db.commit()
    db.refresh(user)

    return profile_data(user)


@router.post("/eval/token")
def evaluation_token(
    data: Profile,
    db: Session = Depends(get_db)
):
    user = User(
        name="Evaluation User",
        email=f"eval-{uuid.uuid4().hex}@example.com",
        password_hash=password_hasher.hash(
            secrets.token_urlsafe(32)
        ),
        **data.model_dump()
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return {"token": create_token(user.id)}