import csv
import io
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.models.action_log import ActionLog
from app.models.login_log import LoginLog
from app.models.user_details import UserDetails
from app.repositories.user_tracking_repository import user_tracking_repository
from app.schemas.user_tracking_schema import (
    ActionLogCreate,
    LoginLogCreate,
    UserDetailsOut,
    UserDetailsUploadResponse,
    ActionLogBackfillResponse,
)
from app.utils.helpers import generate_uuid, utcnow

VALID_ROLES: Dict[str, str] = {
    "CSP": "CSP",
    "CBD": "CBD",
    "GENERAL": "General",
}

ROLE_PRECEDENCE: Dict[str, int] = {
    "CSP": 1,
    "CBD": 2,
    "General": 3,
}

FOOD_TRUE_VALUES = {"true", "yes", "y", "1", "food"}
FOOD_FALSE_VALUES = {"false", "no", "n", "0", "non-food", "nonfood", "non_food"}


class UserTrackingService:

    @staticmethod
    def parse_food_flag(raw_value: Any) -> Optional[bool]:
        """Read a food or not cell. None means the column was not in the file.

        A blank cell means not a food user. An unrecognised value is rejected
        so it is not stored as false by mistake.
        """
        if raw_value is None:
            return None
        text = str(raw_value).strip().lower()
        if not text:
            return False
        if text in FOOD_TRUE_VALUES:
            return True
        if text in FOOD_FALSE_VALUES:
            return False
        raise ValueError(text)

    @staticmethod
    def normalize_user_records(raw_rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        valid_records: Dict[str, Dict[str, Any]] = {}

        for row in raw_rows:
            raw_email = row.get("email")
            raw_role = row.get("role")
            raw_market = row.get("market")

            if not raw_email or not raw_role or not raw_market:
                continue

            email = str(raw_email).strip().lower()
            role_str = str(raw_role).strip()
            market = str(raw_market).strip()

            if not email or not role_str or not market:
                continue

            role_upper = role_str.upper()
            if role_upper not in VALID_ROLES:
                continue

            has_food_flag = "is_food_user" in row
            if has_food_flag:
                try:
                    food_flag = UserTrackingService.parse_food_flag(row.get("is_food_user"))
                except ValueError:
                    continue
            else:
                food_flag = None

            canonical_role = VALID_ROLES[role_upper]
            record = {
                "email": email,
                "role": canonical_role,
                "market": market,
            }
            if food_flag is not None:
                record["is_food_user"] = food_flag

            if email not in valid_records:
                valid_records[email] = record
            else:
                existing_role = valid_records[email]["role"]
                existing_prio = ROLE_PRECEDENCE.get(existing_role, 999)
                new_prio = ROLE_PRECEDENCE.get(canonical_role, 999)

                if new_prio < existing_prio:
                    # Higher privilege role wins (CSP > CBD > General)
                    valid_records[email]["role"] = canonical_role
                    valid_records[email]["market"] = market
                    if "is_food_user" in record:
                        valid_records[email]["is_food_user"] = record["is_food_user"]
                elif new_prio == existing_prio:
                    # Same role priority, later row updates market
                    valid_records[email]["market"] = market
                    if "is_food_user" in record:
                        valid_records[email]["is_food_user"] = record["is_food_user"]

        return list(valid_records.values())

    def record_login(self, db: Session, payload: LoginLogCreate) -> LoginLog:
        """Create a new login_log entry."""
        log = LoginLog(
            id=generate_uuid(),
            user_email=payload.user_email.strip() if payload.user_email else None,
            role=payload.role.strip() if payload.role else None,
            login_time=utcnow(),
        )
        return user_tracking_repository.create_login_log(db, log)

    def record_action(self, db: Session, payload: ActionLogCreate) -> ActionLog:
        """
        Create a new action_log entry.
        Action can be VIEW, EXPORT, DRAFT, TRACK, or any custom action string.
        """
        log = ActionLog(
            id=generate_uuid(),
            pager_id=payload.pager_id.strip() if payload.pager_id else None,
            user_email=payload.user_email.strip() if payload.user_email else None,
            role=payload.role.strip() if payload.role else None,
            market=payload.market.strip() if payload.market else None,
            action=payload.action.strip() if payload.action else None,
            date_time=utcnow(),
        )
        return user_tracking_repository.create_action_log(db, log)

    def get_user_details(self, db: Session, email: str) -> UserDetails:
        """
        Fetch a user_details record by email.
        Raises 404 if the user is not found.
        """
        cleaned_email = email.strip().lower()
        user = user_tracking_repository.get_user_by_email(db, cleaned_email)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"User details not found for email: {cleaned_email}",
            )
        return user

    async def upload_user_details_csv(
        self, db: Session, file: UploadFile
    ) -> UserDetailsUploadResponse:
        """
        Parse an uploaded CSV file containing columns:
        - email_id (or email)
        - role
        - market
        - is_food_user (optional; also food_user, food, or food_or_not)
        Performs normalization, validation, and role-precedence deduplication before UPSERT:
        - Removes rows with empty email, role, or market.
        - Validates role is strictly CSP, CBD, or General. Food is never stored in role.
        - Reads food or not into is_food_user when that column is present.
        - A file without the food column does not change an existing food flag.
        - Converts email addresses to lowercase.
        - Resolves duplicates by selecting highest privilege role (CSP > CBD > General).
        - Performs an UPSERT into user_details.
        """
        if not file.filename.lower().endswith((".csv", ".txt")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only CSV files (.csv) are accepted.",
            )

        content_bytes = await file.read()
        if not content_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The uploaded CSV file is empty.",
            )

        # Decode with utf-8-sig (handles Excel BOM) or utf-8
        try:
            content_text = content_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            try:
                content_text = content_bytes.decode("utf-8")
            except UnicodeDecodeError:
                content_text = content_bytes.decode("latin-1")

        csv_reader = csv.DictReader(io.StringIO(content_text))
        if not csv_reader.fieldnames:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Could not parse headers from CSV file.",
            )

        # Normalize field names to detect email_id / email, role, market
        header_map = {}
        for raw_header in csv_reader.fieldnames:
            if not raw_header:
                continue
            cleaned = raw_header.strip().lower().replace(" ", "_")
            if cleaned in ("email_id", "email", "emailid", "user_email", "useremail"):
                header_map["email"] = raw_header
            elif cleaned in ("role", "user_role", "userrole"):
                header_map["role"] = raw_header
            elif cleaned in ("market", "user_market", "region"):
                header_map["market"] = raw_header
            elif cleaned in (
                "is_food_user",
                "food_user",
                "is_food",
                "food",
                "food_or_not",
            ):
                header_map["is_food_user"] = raw_header

        if "email" not in header_map:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="CSV must contain an 'email_id' or 'email' column.",
            )

        has_food_column = "is_food_user" in header_map
        raw_rows = []
        for row in csv_reader:
            parsed = {
                "email": row.get(header_map["email"]) if "email" in header_map else None,
                "role": row.get(header_map["role"]) if "role" in header_map else None,
                "market": row.get(header_map["market"]) if "market" in header_map else None,
            }
            if has_food_column:
                parsed["is_food_user"] = row.get(header_map["is_food_user"])
            raw_rows.append(parsed)

        # Apply normalization, validation, and role-precedence deduplication
        rows_to_process = self.normalize_user_records(raw_rows)

        if not rows_to_process:
            return UserDetailsUploadResponse(
                message="No valid user records to process after normalization.",
                total_processed=0,
                inserted=0,
                updated=0,
                users=[],
            )

        inserted_count, updated_count, processed_records = await run_in_threadpool(
            user_tracking_repository.bulk_upsert_user_details, db, rows_to_process
        )

        return UserDetailsUploadResponse(
            message="User details processed successfully.",
            total_processed=len(processed_records),
            inserted=inserted_count,
            updated=updated_count,
            users=[UserDetailsOut.model_validate(u) for u in processed_records],
        )

    async def backfill_past_action_logs(
        self, db: Session, skip_existing: bool = True
    ) -> ActionLogBackfillResponse:
        """
        Backfill action_log entries for past pagers:
        - action='DRAFT' for all pagers
        - action='TRACK' for unique pagers with tracks in pager, pillar, or pillar_initiative
        """
        total, draft_cnt, track_cnt, skipped = await run_in_threadpool(
            user_tracking_repository.backfill_past_action_logs,
            db,
            skip_existing,
        )
        total_created = draft_cnt + track_cnt
        return ActionLogBackfillResponse(
            message=f"Backfilled {total_created} action logs ({draft_cnt} DRAFT, {track_cnt} TRACK) successfully.",
            total_pagers=total,
            draft_logs_created=draft_cnt,
            track_logs_created=track_cnt,
            logs_created=total_created,
            skipped_existing=skipped,
        )

    # Alias for backward compatibility
    async def backfill_past_draft_action_logs(
        self, db: Session, skip_existing: bool = True
    ) -> ActionLogBackfillResponse:
        return await self.backfill_past_action_logs(db, skip_existing)
user_tracking_service = UserTrackingService()