"""FastAPI application entry point."""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.core.config import settings
from app.core.database import SessionLocal, engine
from app.routers.arcade import router as arcade_router
from app.routers.audio import router as audio_router
from app.routers.auth import router as auth_router
from app.routers.dictionary import router as dictionary_router
from app.routers.engagement import router as engagement_router
from app.routers.grammar import router as grammar_router
from app.routers.immersion import router as immersion_router
from app.routers.intelligence import router as intelligence_router
from app.routers.jlpt import router as jlpt_router
from app.routers.kana import router as kana_router
from app.routers.kanji import router as kanji_router
from app.routers.learning_path import router as path_router
from app.routers.listening import router as listening_router
from app.routers.mistakes import router as mistakes_router
from app.routers.notifications import router as notifications_router
from app.routers.personalized import router as personalized_router
from app.routers.reading import router as reading_router
from app.routers.sentences import router as sentences_router
from app.routers.speaking import router as speaking_router
from app.routers.srs import router as srs_router
from app.routers.vocab import router as vocab_router
from app.routers.writing import router as writing_router

from app.services.notification_scheduler import run_notification_dispatch_cycle
from app.services.web_push import is_vapid_configured

_logger = logging.getLogger(__name__)


async def _push_scheduler_loop() -> None:
    interval = max(60, int(settings.push_scheduler_interval_seconds or 300))
    while True:
        await asyncio.sleep(interval)
        try:
            def _run_once() -> None:
                db = SessionLocal()
                try:
                    run_notification_dispatch_cycle(db)
                finally:
                    db.close()

            await asyncio.to_thread(_run_once)
        except Exception:
            _logger.exception("Scheduled push notification dispatch cycle failed")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    task: asyncio.Task[None] | None = None
    if (
        settings.push_scheduler_enabled
        and is_vapid_configured()
        and settings.environment.strip().lower() != "test"
    ):
        task = asyncio.create_task(_push_scheduler_loop())
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title="Tulumi Japanese Learning API",
    version="1.15.27",
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, _exc: Exception) -> JSONResponse:
    """Prevent leaking internal stack traces while preserving CORS headers so browsers see JSON errors."""
    headers: dict[str, str] = {}
    origin = request.headers.get("origin")
    if origin and (origin in settings.cors_origin_list or "*" in settings.cors_origin_list):
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"
        headers["Vary"] = "Origin"
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
        headers=headers,
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api/v1")
app.include_router(dictionary_router, prefix="/api/v1")
app.include_router(audio_router, prefix="/api/v1")
app.include_router(arcade_router, prefix="/api/v1")
app.include_router(engagement_router, prefix="/api/v1")
app.include_router(grammar_router, prefix="/api/v1")
app.include_router(immersion_router, prefix="/api/v1")
app.include_router(intelligence_router, prefix="/api/v1")
app.include_router(jlpt_router, prefix="/api/v1")
app.include_router(path_router, prefix="/api/v1")
app.include_router(listening_router, prefix="/api/v1")
app.include_router(kana_router, prefix="/api/v1")
app.include_router(vocab_router, prefix="/api/v1")
app.include_router(kanji_router, prefix="/api/v1")
app.include_router(sentences_router, prefix="/api/v1")
app.include_router(reading_router, prefix="/api/v1")
app.include_router(speaking_router, prefix="/api/v1")
app.include_router(writing_router, prefix="/api/v1")
app.include_router(srs_router, prefix="/api/v1")
app.include_router(mistakes_router, prefix="/api/v1")
app.include_router(notifications_router, prefix="/api/v1")
app.include_router(personalized_router, prefix="/api/v1")


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Health check endpoint verifying API and PostgreSQL connectivity."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception:
        return {"status": "degraded", "database": "unavailable"}
