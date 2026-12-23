"""C-08 integration tests for quizzes, grading, randomized MCQ index, and Quiz Mistakes deck."""

from __future__ import annotations

import random

import pytest

from app.api.v1.quizzes import _shuffle_options
from app.core.security import create_access_token
from app.db.models import User, Workspace


def test_shuffle_options_preserves_correct_answer_and_varies_position():
    rng = random.Random(42)
    positions = set()
    for _ in range(30):
        opts, idx = _shuffle_options(["Correct", "Wrong A", "Wrong B", "Wrong C"], 0, rng=rng)
        assert opts[idx] == "Correct"
        positions.add(idx)
    assert len(positions) >= 3


@pytest.fixture
def qz_env(client, db_session, test_settings):
    owner = User(email="c08-owner@campus.edu", full_name="Owner", password_hash="unused")
    other = User(email="c08-other@campus.edu", full_name="Other", password_hash="unused")
    ws = Workspace(owner=owner, name="Databases", subject_code="CS304")
    db_session.add_all([ws, other])
    db_session.commit()
    return {
        "wid": ws.id,
        "owner": {"Authorization": f"Bearer {create_access_token(str(owner.id), test_settings)}"},
        "other": {"Authorization": f"Bearer {create_access_token(str(other.id), test_settings)}"},
    }


def test_quiz_grading_and_save_missed_to_fsrs_deck(client, qz_env):
    base = f"/api/v1/workspaces/{qz_env['wid']}"
    quiz = client.post(f"{base}/quizzes", headers=qz_env["owner"], json={"title": "Normal Forms"}).json()
    qid = quiz["id"]
    assert client.get(f"{base}/quizzes", headers=qz_env["other"]).status_code == 403

    q1 = client.post(
        f"{base}/quizzes/{qid}/questions",
        headers=qz_env["owner"],
        json={
            "qtype": "mcq",
            "prompt": "Which normal form removes partial dependencies?",
            "options": ["1NF", "2NF", "3NF", "BCNF"],
            "correct_index": 1,
            "hint": "Think about composite primary keys.",
            "explanation": "2NF eliminates partial dependencies on a composite key.",
        },
    ).json()
    q2 = client.post(
        f"{base}/quizzes/{qid}/questions",
        headers=qz_env["owner"],
        json={
            "qtype": "true_false",
            "prompt": "Every BCNF schema is in 3NF.",
            "options": ["True", "False"],
            "correct_index": 0,
            "explanation": "BCNF is strictly stronger than 3NF.",
        },
    ).json()

    attempt = client.post(f"{base}/quizzes/{qid}/attempts", headers=qz_env["owner"]).json()
    graded = client.post(
        f"{base}/attempts/{attempt['id']}/submit",
        headers=qz_env["owner"],
        json={"answers": {q1["id"]: 0, q2["id"]: 0}},
    ).json()
    assert graded["score_correct"] == 1 and graded["score_total"] == 2
    assert graded["score_pct"] == 50.0 and graded["missed_question_ids_json"] == [q1["id"]]

    saved = client.post(f"{base}/attempts/{attempt['id']}/save-missed-flashcards", headers=qz_env["owner"]).json()
    assert saved["saved_count"] == 1 and saved["deck_id"] is not None

    cards = client.get(f"{base}/flashcard-decks/{saved['deck_id']}/cards", headers=qz_env["owner"]).json()
    assert len(cards) == 1 and cards[0]["back"] == "2NF"
