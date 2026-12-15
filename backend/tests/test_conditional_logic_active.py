"""Hidden-branch answers must not activate later questions."""

from __future__ import annotations

from app.services.conditional_logic import filter_active_answers


def test_filter_active_answers_drops_hidden_and_breaks_chain() -> None:
    q_by_id = {
        "q1": {"conditional_logic": None},
        "q2": {
            "conditional_logic": {
                "operator": "AND",
                "rules": [{"question_id": "q1", "op": "eq", "value": "yes"}],
            }
        },
        "q3": {
            "conditional_logic": {
                "operator": "AND",
                "rules": [{"question_id": "q2", "op": "eq", "value": "a"}],
            }
        },
    }
    # Respondent answered the branch, then flipped q1 to no — ghost values remain.
    answered = {"q1": "no", "q2": "a", "q3": "extra"}
    kept = filter_active_answers(
        question_order=["q1", "q2", "q3"],
        q_by_id=q_by_id,
        answered=answered,
    )
    assert kept == {"q1": "no"}


def test_filter_active_answers_keeps_visible_branch() -> None:
    q_by_id = {
        "q1": {"conditional_logic": None},
        "q2": {
            "conditional_logic": {
                "operator": "AND",
                "rules": [{"question_id": "q1", "op": "eq", "value": "yes"}],
            }
        },
    }
    kept = filter_active_answers(
        question_order=["q1", "q2"],
        q_by_id=q_by_id,
        answered={"q1": "yes", "q2": "a"},
    )
    assert kept == {"q1": "yes", "q2": "a"}
