"""add reading library, progress, bookmarks, quizzes, saved vocab, and reader preferences

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-15 01:15:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0007"
down_revision: str | Sequence[str] | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reading_books",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("slug", sa.String(length=128), nullable=False, unique=True),
        sa.Column("title", sa.String(length=256), nullable=False),
        sa.Column("english_title", sa.String(length=256), nullable=False, server_default=""),
        sa.Column("romaji_title", sa.String(length=256), nullable=False, server_default=""),
        sa.Column("author", sa.String(length=160), nullable=False, server_default="Unknown"),
        sa.Column("difficulty", sa.String(length=24), nullable=False, server_default="unclassified"),
        sa.Column("jlpt_level", sa.Integer(), nullable=True),
        sa.Column("genre", sa.String(length=32), nullable=False, server_default="everyday_life"),
        sa.Column(
            "genres",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("estimated_minutes", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("word_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cover_theme", sa.String(length=32), nullable=False, server_default="dusty"),
        sa.Column("cover_image_url", sa.Text(), nullable=True),
        sa.Column("source_name", sa.String(length=120), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("source_id", sa.String(length=128), nullable=True),
        sa.Column("copyright_notice", sa.Text(), nullable=False, server_default=""),
        sa.Column("license", sa.String(length=120), nullable=False),
        sa.Column("is_featured", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("is_external_only", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("external_url", sa.Text(), nullable=True),
        sa.Column("audio_url", sa.Text(), nullable=True),
        sa.Column("has_audio", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("has_furigana", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("has_translation", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column(
            "chapters",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column(
            "quiz",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column(
            "vocab_keywords",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column(
            "imported_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_reading_books_slug", "reading_books", ["slug"], unique=True)
    op.create_index("ix_reading_books_difficulty", "reading_books", ["difficulty"])
    op.create_index("ix_reading_books_jlpt_level", "reading_books", ["jlpt_level"])
    op.create_index("ix_reading_books_genre", "reading_books", ["genre"])

    op.create_table(
        "reading_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "book_id",
            sa.Integer(),
            sa.ForeignKey("reading_books.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("current_chapter", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("current_page", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("pages_completed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_pages", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("percent_completed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_reading_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "last_read_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint("user_id", "book_id", name="uq_reading_progress_user_book"),
    )
    op.create_index("ix_reading_progress_user_id", "reading_progress", ["user_id"])
    op.create_index("ix_reading_progress_book_id", "reading_progress", ["book_id"])

    op.create_table(
        "reading_bookmarks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "book_id",
            sa.Integer(),
            sa.ForeignKey("reading_books.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("chapter_index", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("page_index", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("paragraph_index", sa.Integer(), nullable=True),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("excerpt", sa.String(length=240), nullable=False, server_default=""),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_reading_bookmarks_user_id", "reading_bookmarks", ["user_id"])
    op.create_index("ix_reading_bookmarks_book_id", "reading_bookmarks", ["book_id"])

    op.create_table(
        "reading_quiz_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "book_id",
            sa.Integer(),
            sa.ForeignKey("reading_books.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("passed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column(
            "answers",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column(
            "attempted_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_reading_quiz_attempts_user_id", "reading_quiz_attempts", ["user_id"])
    op.create_index("ix_reading_quiz_attempts_book_id", "reading_quiz_attempts", ["book_id"])

    op.create_table(
        "reading_saved_vocab",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "book_id",
            sa.Integer(),
            sa.ForeignKey("reading_books.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "vocab_id",
            sa.Integer(),
            sa.ForeignKey("vocab_items.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("surface_word", sa.String(length=128), nullable=False),
        sa.Column("context_sentence", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "saved_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint("user_id", "vocab_id", name="uq_reading_saved_user_vocab"),
    )
    op.create_index("ix_reading_saved_vocab_user_id", "reading_saved_vocab", ["user_id"])
    op.create_index("ix_reading_saved_vocab_book_id", "reading_saved_vocab", ["book_id"])

    op.create_table(
        "user_reading_preferences",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("furigana_enabled", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("translation_mode", sa.String(length=24), nullable=False, server_default="below"),
        sa.Column("reader_mode", sa.String(length=24), nullable=False, server_default="paginated"),
        sa.Column("font_size", sa.String(length=16), nullable=False, server_default="md"),
        sa.Column(
            "show_romaji_in_lookup", sa.Boolean(), nullable=False, server_default="false"
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )


def downgrade() -> None:
    op.drop_table("user_reading_preferences")
    op.drop_index("ix_reading_saved_vocab_book_id", table_name="reading_saved_vocab")
    op.drop_index("ix_reading_saved_vocab_user_id", table_name="reading_saved_vocab")
    op.drop_table("reading_saved_vocab")
    op.drop_index("ix_reading_quiz_attempts_book_id", table_name="reading_quiz_attempts")
    op.drop_index("ix_reading_quiz_attempts_user_id", table_name="reading_quiz_attempts")
    op.drop_table("reading_quiz_attempts")
    op.drop_index("ix_reading_bookmarks_book_id", table_name="reading_bookmarks")
    op.drop_index("ix_reading_bookmarks_user_id", table_name="reading_bookmarks")
    op.drop_table("reading_bookmarks")
    op.drop_index("ix_reading_progress_book_id", table_name="reading_progress")
    op.drop_index("ix_reading_progress_user_id", table_name="reading_progress")
    op.drop_table("reading_progress")
    op.drop_index("ix_reading_books_genre", table_name="reading_books")
    op.drop_index("ix_reading_books_jlpt_level", table_name="reading_books")
    op.drop_index("ix_reading_books_difficulty", table_name="reading_books")
    op.drop_index("ix_reading_books_slug", table_name="reading_books")
    op.drop_table("reading_books")
