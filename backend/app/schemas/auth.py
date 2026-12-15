"""Pydantic schemas for authentication requests and responses."""

import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserRegisterRequest(BaseModel):
    """Payload for creating a new user account."""

    email: EmailStr
    username: str = Field(min_length=2, max_length=50)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("username")
    @classmethod
    def trim_username(cls, value: str) -> str:
        trimmed = value.strip()
        if len(trimmed) < 2:
            raise ValueError("Username must be at least 2 characters")
        return trimmed


class UserLoginRequest(BaseModel):
    """Payload for logging in with email and password."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class UserResponse(BaseModel):
    """Public user representation returned to the frontend."""

    id: uuid.UUID
    email: str
    username: str

    model_config = ConfigDict(from_attributes=True)


class AuthResponse(BaseModel):
    """Response returned on successful login or registration."""

    access_token: str
    token_type: str = "bearer"
    user: UserResponse
