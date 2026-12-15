"""Shared typed builders for the 12-chapter full-teaching-mode Japanese curriculum."""

from typing import Any


def ex(
    japanese: str,
    reading: str,
    english: str,
    breakdown: str,
    explanation: str,
) -> dict[str, Any]:
    """Create a verified worked Japanese example with reading, translation, and explanation."""
    return {
        "japanese": japanese,
        "reading": reading,
        "english": english,
        "breakdown": breakdown,
        "explanation": explanation,
    }


def q(
    qtype: str,
    question: str,
    options: list[str],
    correct_answer: str,
    explanation: str,
    reading_hint: str | None = None,
    passage: str | None = None,
    tiles: list[str] | None = None,
    pairs: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Create a multi-type practice or quiz item."""
    return {
        "question_type": qtype,
        "question": question,
        "reading_hint": reading_hint,
        "passage": passage,
        "options": options,
        "tiles": tiles or [],
        "pairs": pairs or [],
        "correct_answer": correct_answer,
        "explanation": explanation,
    }


def match_q(
    question: str,
    pairs: list[tuple[str, str]],
    explanation: str,
    reading_hint: str | None = None,
) -> dict[str, Any]:
    """Create an interactive matching exercise where learners pair left items to right meanings."""
    formatted_pairs = [{"left": l, "right": r} for l, r in pairs]
    canonical = " | ".join(f"{l}={r}" for l, r in pairs)
    return q(
        qtype="matching",
        question=question,
        options=[],
        correct_answer=canonical,
        explanation=explanation,
        reading_hint=reading_hint,
        pairs=formatted_pairs,
    )


def order_q(
    question: str,
    tiles: list[str],
    correct_sequence: list[str],
    explanation: str,
    reading_hint: str | None = None,
) -> dict[str, Any]:
    """Create a click-to-order sentence construction exercise."""
    canonical = " / ".join(correct_sequence)
    return q(
        qtype="sentence_order",
        question=question,
        options=[],
        correct_answer=canonical,
        explanation=explanation,
        reading_hint=reading_hint,
        tiles=tiles,
    )


def sec(heading: str, body: str, bullets: list[str] | None = None) -> dict[str, Any]:
    """Create one structured teaching section inside a lesson."""
    return {
        "heading": heading,
        "body": body,
        "bullets": bullets or [],
    }


def lesson(
    *,
    slug: str,
    title: str,
    summary: str,
    tae_kim_ref: str,
    xp_reward: int,
    estimated_minutes: int,
    objectives: list[str],
    introduction: str,
    explanation_sections: list[dict[str, Any]],
    key_points: list[str],
    vocab_notes: list[str],
    examples: list[dict[str, Any]],
    lesson_summary: str,
    concept_review: list[str],
    practice: list[dict[str, Any]],
    quiz: list[dict[str, Any]],
    action_route: str,
    action_label: str,
    legacy_slugs: list[str] | None = None,
) -> dict[str, Any]:
    """Build a complete full-teaching-mode lesson payload."""
    assert len(examples) >= 10, f"Lesson {slug} must have at least 10 examples"
    assert len(quiz) >= 4, f"Lesson {slug} must have at least 4 quiz questions"
    return {
        "slug": slug,
        "legacy_slugs": legacy_slugs or [],
        "title": title,
        "summary": summary,
        "tae_kim_ref": tae_kim_ref,
        "xp_reward": xp_reward,
        "passing_score": 75,
        "estimated_minutes": estimated_minutes,
        "objectives": objectives,
        "introduction": introduction,
        "explanation_sections": explanation_sections,
        "key_points": key_points,
        "vocab_notes": vocab_notes,
        "examples": examples,
        "lesson_summary": lesson_summary,
        "concept_review": concept_review,
        "practice": practice,
        "quiz": quiz,
        "action_route": action_route,
        "action_label": action_label,
    }
