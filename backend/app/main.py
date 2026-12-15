"""FastAPI application entry point."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.routers.arcade import router as arcade_router
from app.routers.audio import router as audio_router
from app.routers.auth import router as auth_router
from app.routers.engagement import router as engagement_router
from app.routers.grammar import router as grammar_router
from app.routers.immersion import router as immersion_router
from app.routers.jlpt import router as jlpt_router
from app.routers.kana import router as kana_router
from app.routers.kanji import router as kanji_router
from app.routers.learning_path import router as path_router
from app.routers.listening import router as listening_router
from app.routers.mistakes import router as mistakes_router
from app.routers.personalized import router as personalized_router
from app.routers.reading import router as reading_router
from app.routers.sentences import router as sentences_router
from app.routers.speaking import router as speaking_router
from app.routers.srs import router as srs_router
from app.routers.vocab import router as vocab_router
from app.routers.writing import router as writing_router

app = FastAPI(
    title="Tulumi Japanese Learning API",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api/v1")
app.include_router(audio_router, prefix="/api/v1")
app.include_router(arcade_router, prefix="/api/v1")
app.include_router(engagement_router, prefix="/api/v1")
app.include_router(grammar_router, prefix="/api/v1")
app.include_router(immersion_router, prefix="/api/v1")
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
app.include_router(personalized_router, prefix="/api/v1")


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Simple health check endpoint."""
    return {"status": "ok"}
