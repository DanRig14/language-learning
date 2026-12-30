"""Alembic migration environment configuration."""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import settings
from app.core.database import Base
from app.models.arcade import (  # noqa: F401
    ArcadeProgress,
    ArcadeSession,
    ItemMastery,
    UserWeeklyChallenge,
)
from app.models.audio import AudioAsset, UserAudioPreference  # noqa: F401
from app.models.engagement import (  # noqa: F401
    Achievement,
    DailyActivityLog,
    LearningPathProgress,
    LessonSessionState,
    UserAchievement,
    UserDailyChallenge,
    UserLearningProfile,
    XpEvent,
)
from app.models.grammar import GrammarPoint, GrammarSource, LessonGrammarLink, UserGrammarProgress  # noqa: F401
from app.models.immersion import (  # noqa: F401
    ImmersionAttempt,
    ImmersionEncounteredVocab,
    ImmersionScenario,
    ImmersionScenarioProgress,
    ImmersionTurnLog,
)
from app.models.intelligence import (  # noqa: F401
    ConceptEvidence,
    ConceptProgress,
    WorldReadinessSnapshot,
)
from app.models.jlpt import (  # noqa: F401
    JlptExamAttempt,
    JlptExamResponse,
    JlptQuestion,
    JlptQuestionStat,
    UserJlptProfile,
)
from app.models.kana import KanaCharacter, KanaReviewLog, KanaSrsCard  # noqa: F401
from app.models.listening import ListeningAttemptLog, ListeningLessonProgress  # noqa: F401
from app.models.notifications import (  # noqa: F401
    NotificationDeliveryLog,
    NotificationPreference,
    PushSubscription,
    SavedNotificationPhrase,
)
from app.models.speaking import SpeakingScenarioProgress, SpeakingSessionLog  # noqa: F401
from app.models.writing import WritingJournalEntry, WritingPracticeLog  # noqa: F401
from app.models.reading import (  # noqa: F401
    ReadingBook,
    ReadingBookmark,
    ReadingProgress,
    ReadingQuizAttempt,
    ReadingSavedVocab,
    UserReadingPreference,
)
from app.models.srs_mistakes import (  # noqa: F401
    GrammarReviewLog,
    GrammarSrsCard,
    MistakeEntry,
)
from app.models.user import OAuthAccount, User  # noqa: F401
from app.models.vocab_kanji import (  # noqa: F401
    KanjiItem,
    KanjiReviewLog,
    KanjiSrsCard,
    VocabItem,
    VocabReviewLog,
    VocabSrsCard,
)

config = context.config
# Escape '%' for ConfigParser when DATABASE_URL contains URL-encoded password characters
config.set_main_option(
    "sqlalchemy.url",
    settings.sqlalchemy_database_url.replace("%", "%%"),
)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
