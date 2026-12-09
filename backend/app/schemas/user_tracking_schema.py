"""
Pydantic schemas for user tracking:
- LoginLogCreate / LoginLogOut
- ActionLogCreate / ActionLogOut
- UserDetailsOut / UserDetailsUploadResponse
"""

from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel


class LoginLogCreate(BaseModel):
    user_email: str
    role: Optional[str] = None


class LoginLogOut(BaseModel):
    id: str
    user_email: Optional[str] = None
    role: Optional[str] = None
    login_time: Optional[datetime] = None

    model_config = {"from_attributes": True}


class ActionLogCreate(BaseModel):
    pager_id: Optional[str] = None
    user_email: Optional[str] = None
    role: Optional[str] = None
    market: Optional[str] = None
    action: str  # e.g., VIEW, EXPORT, DRAFT, TRACK, or any custom action string


class ActionLogOut(BaseModel):
    id: str
    pager_id: Optional[str] = None
    user_email: Optional[str] = None
    role: Optional[str] = None
    market: Optional[str] = None
    date_time: Optional[datetime] = None
    action: Optional[str] = None

    model_config = {"from_attributes": True}


class UserDetailsOut(BaseModel):
    email: str
    role: Optional[str] = None
    market: Optional[str] = None
    is_food_user: bool = False
    created_at: Optional[datetime] = None
    last_updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class UserDetailsUploadResponse(BaseModel):
    message: str
    total_processed: int
    inserted: int
    updated: int
    users: List[UserDetailsOut] = []

class ActionLogBackfillResponse(BaseModel):
    message: str
    total_pagers: int
    draft_logs_created: int = 0
    track_logs_created: int = 0
    logs_created: int = 0
    skipped_existing: int = 0