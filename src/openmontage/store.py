"""Small SQLite-backed job store for the single-machine worker."""

import json
import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import uuid4

from openmontage.contracts import JobCreateRequest


def utc_now() -> str:
    return datetime.now(UTC).isoformat()


class JobStore:
    def __init__(self, database_path: Path) -> None:
        self.database_path = database_path
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=30)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    def _initialize(self) -> None:
        with closing(self._connect()) as connection, connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY,
                    status TEXT NOT NULL,
                    request_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    attempts INTEGER NOT NULL DEFAULT 0,
                    cancel_requested INTEGER NOT NULL DEFAULT 0,
                    artifact_path TEXT,
                    error TEXT
                )
                """
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_jobs_status_created "
                "ON jobs(status, created_at)"
            )

    @staticmethod
    def _decode(row: sqlite3.Row | None) -> dict[str, Any] | None:
        if row is None:
            return None
        item = dict(row)
        item["request"] = json.loads(item.pop("request_json"))
        item["cancel_requested"] = bool(item["cancel_requested"])
        return item

    def create(self, request: JobCreateRequest) -> dict[str, Any]:
        job_id = str(uuid4())
        now = utc_now()
        with closing(self._connect()) as connection, connection:
            connection.execute(
                """
                INSERT INTO jobs (id, status, request_json, created_at, updated_at)
                VALUES (?, 'queued', ?, ?, ?)
                """,
                (job_id, request.model_dump_json(), now, now),
            )
        job = self.get(job_id)
        assert job is not None
        return job

    def get(self, job_id: str) -> dict[str, Any] | None:
        with closing(self._connect()) as connection, connection:
            row = connection.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        return self._decode(row)

    def claim_next(self) -> dict[str, Any] | None:
        """Atomically claim the oldest queued job; safe for competing local workers."""
        connection = self._connect()
        try:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute(
                "SELECT id FROM jobs WHERE status = 'queued' "
                "AND cancel_requested = 0 ORDER BY created_at LIMIT 1"
            ).fetchone()
            if row is None:
                connection.commit()
                return None

            job_id = row["id"]
            connection.execute(
                """
                UPDATE jobs
                SET status = 'running', attempts = attempts + 1, updated_at = ?
                WHERE id = ? AND status = 'queued'
                """,
                (utc_now(), job_id),
            )
            claimed = connection.execute(
                "SELECT * FROM jobs WHERE id = ?", (job_id,)
            ).fetchone()
            connection.commit()
            return self._decode(claimed)
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def is_cancel_requested(self, job_id: str) -> bool:
        with closing(self._connect()) as connection, connection:
            row = connection.execute(
                "SELECT cancel_requested FROM jobs WHERE id = ?", (job_id,)
            ).fetchone()
        return row is None or bool(row["cancel_requested"])

    def request_cancel(self, job_id: str) -> dict[str, Any] | None:
        with closing(self._connect()) as connection, connection:
            connection.execute(
                """
                UPDATE jobs
                SET status = CASE WHEN status = 'queued' THEN 'cancelled' ELSE status END,
                    cancel_requested = CASE
                        WHEN status = 'running' THEN 1
                        ELSE cancel_requested
                    END,
                    updated_at = ?
                WHERE id = ? AND status IN ('queued', 'running')
                """,
                (utc_now(), job_id),
            )
        return self.get(job_id)

    def mark_succeeded(self, job_id: str, artifact_path: str) -> bool:
        with closing(self._connect()) as connection, connection:
            cursor = connection.execute(
                """
                UPDATE jobs
                SET status = 'succeeded', artifact_path = ?, updated_at = ?
                WHERE id = ? AND status = 'running' AND cancel_requested = 0
                """,
                (artifact_path, utc_now(), job_id),
            )
        return cursor.rowcount == 1

    def mark_cancelled(self, job_id: str) -> None:
        with closing(self._connect()) as connection, connection:
            connection.execute(
                """
                UPDATE jobs SET status = 'cancelled', updated_at = ?
                WHERE id = ? AND status = 'running'
                """,
                (utc_now(), job_id),
            )

    def mark_failed(self, job_id: str, error: str) -> None:
        """Mark a job failed unless a concurrent cancellation won the race."""
        with closing(self._connect()) as connection, connection:
            connection.execute(
                """
                UPDATE jobs
                SET status = CASE
                        WHEN cancel_requested = 1 THEN 'cancelled'
                        ELSE 'failed'
                    END,
                    error = CASE
                        WHEN cancel_requested = 1 THEN NULL
                        ELSE ?
                    END,
                    updated_at = ?
                WHERE id = ? AND status = 'running'
                """,
                (error[:2000], utc_now(), job_id),
            )
