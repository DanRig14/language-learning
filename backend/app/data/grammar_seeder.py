"""Idempotent seeder for the unified Japanese grammar knowledge base."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.data.grammar_kb_seed import (
    GRAMMAR_COMPARISONS_SEED,
    GRAMMAR_POINTS_SEED,
    GRAMMAR_SOURCES_SEED,
)
from app.models.grammar import (
    GrammarComparison,
    GrammarExample,
    GrammarPoint,
    GrammarQuestion,
    GrammarSource,
    LessonGrammarLink,
)


def seed_grammar_knowledge_base(db: Session) -> None:
    """Ensure grammar sources, points, examples, comparisons, questions, and lesson links exist."""
    existing_sources = {
        s.slug: s for s in db.scalars(select(GrammarSource)).all()
    }
    for src in GRAMMAR_SOURCES_SEED:
        if src["slug"] not in existing_sources:
            db.add(GrammarSource(**src))

    existing_points = {
        p.slug: p for p in db.scalars(select(GrammarPoint)).all()
    }
    if len(existing_points) < len(GRAMMAR_POINTS_SEED):
        for pt in GRAMMAR_POINTS_SEED:
            if pt["slug"] in existing_points:
                continue
            gp = GrammarPoint(
                slug=pt["slug"],
                pattern=pt["pattern"],
                meaning=pt["meaning"],
                jlpt_level=pt["jlpt_level"],
                is_jlpt_estimated=True,
                category=pt["category"],
                difficulty=pt["difficulty"],
                formation_rules=pt["formation_rules"],
                explanation=pt["explanation"],
                when_to_use=pt["when_to_use"],
                when_not_to_use=pt["when_not_to_use"],
                nuances_and_exceptions=pt["nuances_and_exceptions"],
                common_mistakes=pt["common_mistakes"],
                related_slugs=pt["related_slugs"],
                internal_source_refs=pt["internal_source_refs"],
                verification_status="verified",
            )
            db.add(gp)
            db.flush()
            existing_points[gp.slug] = gp

            for ex in pt.get("examples", []):
                db.add(GrammarExample(grammar_point_id=gp.id, **ex))
            for q in pt.get("questions", []):
                db.add(GrammarQuestion(grammar_point_id=gp.id, **q))
            for idx, l_slug in enumerate(pt.get("lesson_slugs", []), start=1):
                db.add(
                    LessonGrammarLink(
                        lesson_slug=l_slug,
                        grammar_point_id=gp.id,
                        display_order=idx,
                    )
                )
        db.flush()

    existing_comparisons = {
        c.slug for c in db.scalars(select(GrammarComparison)).all()
    }
    for comp in GRAMMAR_COMPARISONS_SEED:
        if comp["slug"] in existing_comparisons:
            continue
        p1 = existing_points.get(comp["primary_slug"])
        p2 = existing_points.get(comp["compared_slug"])
        if p1 and p2:
            db.add(
                GrammarComparison(
                    slug=comp["slug"],
                    title=comp["title"],
                    primary_point_id=p1.id,
                    compared_point_id=p2.id,
                    difference_summary=comp["difference_summary"],
                    usage_contrast=comp["usage_contrast"],
                )
            )
    db.commit()
