"""CampusDocs Formal POC Suite Runner (Rules.md §4.1).

Executes POC-3 (multi-document retrieval across two subject sets) and POC-5
(workspace isolation & atomic deletion) directly through the production backend
services (PdfService, ChunkingService, EmbeddingService, VectorService).
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any

import pymupdf
from dotenv import dotenv_values
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.models import ApiUsageLog, Document, User, Workspace  # noqa: E402
from app.services.chunking_service import ChunkingService  # noqa: E402
from app.services.embedding_service import EmbeddingService  # noqa: E402
from app.services.llm_service import GeminiClient, SlidingWindowRateLimiter  # noqa: E402
from app.services.pdf_service import PdfService  # noqa: E402
from app.services.rag_service import RagService  # noqa: E402
from app.services.vector_service import REQUIRED_CHUNK_METADATA_KEYS, VectorService  # noqa: E402


def _ensure_subject_b_fixtures(fixture_dir: Path) -> list[Path]:
    """Create two deterministic multi-page DBMS subject PDFs under data/poc_fixtures/."""
    fixture_dir.mkdir(parents=True, exist_ok=True)
    norm_pdf = fixture_dir / "dbms_unit2_normalization.pdf"
    bplus_pdf = fixture_dir / "dbms_unit4_bplus_trees.pdf"

    doc1 = pymupdf.open()
    p1 = doc1.new_page()
    p1.insert_text(
        (72, 72),
        "DBMS Unit 2 — Functional Dependencies and Normalization\n\n"
        "A relation schema R is in Boyce-Codd Normal Form (BCNF) if for every nontrivial "
        "functional dependency X -> Y that holds on R, X is a superkey of R. "
        "Third Normal Form (3NF) relaxes this by also permitting prime attributes on the right-hand side.",
    )
    p2 = doc1.new_page()
    p2.insert_text(
        (72, 72),
        "Lossless-Join and Dependency-Preserving Decomposition\n\n"
        "Every relation schema has a lossless-join and dependency-preserving 3NF decomposition "
        "via Bernstein's synthesis algorithm, whereas BCNF decompositions always guarantee lossless join "
        "but may occasionally fail to preserve every functional dependency.",
    )
    p3 = doc1.new_page()
    p3.insert_text(
        (72, 72),
        "Canonical Cover and Attribute Closure\n\n"
        "Computing attribute closure X+ under functional dependency set F lets a DBA test superkeys "
        "in polynomial time before decomposing tables into 3NF or BCNF relations.",
    )
    doc1.save(str(norm_pdf))
    doc1.close()

    doc2 = pymupdf.open()
    p4 = doc2.new_page()
    p4.insert_text(
        (72, 72),
        "DBMS Unit 4 — B+ Tree Indexing and Disk Storage\n\n"
        "A B+ Tree is a balanced multi-way search tree optimized for block-oriented disk storage. "
        "Internal nodes store routing search keys and child block pointers, while all data record "
        "pointers reside exclusively in linked leaf nodes for fast range scans.",
    )
    p5 = doc2.new_page()
    p5.insert_text(
        (72, 72),
        "Concurrency Control & Two-Phase Locking\n\n"
        "Strict Two-Phase Locking (Strict 2PL) holds all exclusive write locks until transaction "
        "commit or abort, preventing cascading aborts and guaranteeing conflict serializability.",
    )
    p6 = doc2.new_page()
    p6.insert_text(
        (72, 72),
        "Write-Ahead Logging and ARIES Recovery\n\n"
        "Write-Ahead Logging (WAL) forces log records to stable disk storage before dirty buffer "
        "pages are flushed, enabling redo and undo recovery after system crashes.",
    )
    doc2.save(str(bplus_pdf))
    doc2.close()

    return [norm_pdf, bplus_pdf]


def run_phase2_poc3_and_poc5() -> dict[str, Any]:
    fixture_dir = REPO_ROOT / "data" / "poc_fixtures"
    chroma_dir = REPO_ROOT / "data" / "chroma_poc_formal"
    collection_name = f"poc3_poc5_formal_{uuid.uuid4().hex[:8]}"

    subject_a_pdfs = [
        REPO_ROOT / "docs" / "source-reports" / "CampusDocs_Development_Roadmap_Guide.pdf",
        REPO_ROOT / "docs" / "source-reports" / "CampusDocs_Project_Progress_Report.pdf",
    ]
    for p in subject_a_pdfs:
        if not p.exists():
            raise FileNotFoundError(f"Missing baseline PDF: {p}")
    subject_b_pdfs = _ensure_subject_b_fixtures(fixture_dir)

    pdf_svc = PdfService()
    chunk_svc = ChunkingService(chunk_size=900, chunk_overlap=120)
    emb_svc = EmbeddingService(model_name="all-MiniLM-L6-v2", batch_size=32)
    vec_svc = VectorService(persist_dir=chroma_dir, collection_name=collection_name)

    ws_a_id = uuid.uuid4()
    ws_b_id = uuid.uuid4()

    def _ingest_set(ws_id: uuid.UUID, paths: list[Path]) -> dict[str, Any]:
        doc_records: list[dict[str, Any]] = []
        t0 = time.perf_counter()
        total_chunks = 0
        for path in paths:
            doc_id = uuid.uuid4()
            t_ext0 = time.perf_counter()
            extracted = pdf_svc.extract_pages(path, path.name)
            ext_ms = round((time.perf_counter() - t_ext0) * 1000, 2)

            chunks = chunk_svc.chunk_pages(ws_id, doc_id, path.name, extracted.pages)
            t_emb0 = time.perf_counter()
            embeddings = emb_svc.embed_texts([c.text for c in chunks])
            emb_ms = round((time.perf_counter() - t_emb0) * 1000, 2)

            vec_svc.upsert_chunks(
                ids=[c.chunk_id for c in chunks],
                documents=[c.text for c in chunks],
                embeddings=embeddings,
                metadatas=[c.to_metadata() for c in chunks],
            )
            total_chunks += len(chunks)
            doc_records.append(
                {
                    "document_id": str(doc_id),
                    "file_name": path.name,
                    "page_count": extracted.page_count,
                    "status": extracted.status,
                    "chunk_count": len(chunks),
                    "extract_ms": ext_ms,
                    "embed_ms": emb_ms,
                }
            )
        total_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "workspace_id": str(ws_id),
            "documents": doc_records,
            "active_doc_ids": [d["document_id"] for d in doc_records],
            "total_chunks": total_chunks,
            "total_ingest_ms": total_ms,
        }

    try:
        set_a = _ingest_set(ws_a_id, subject_a_pdfs)
        set_b = _ingest_set(ws_b_id, subject_b_pdfs)

        # Verify 100% canonical metadata intact in ChromaDB across all stored chunks
        all_stored = vec_svc.collection.get(include=["metadatas"])
        total_stored = len(all_stored["ids"])
        metadata_failures = [
            meta
            for meta in all_stored["metadatas"]
            if not REQUIRED_CHUNK_METADATA_KEYS.issubset(set(meta.keys()))
        ]

        # POC-3: Multi-document retrieval across both subject sets
        queries_a = [
            "What is the technology stack proposed for CampusDocs?",
            "How does CampusDocs prevent cross-workspace leakage?",
            "What are the proof-of-concept tests POC-1 through POC-8?",
        ]
        queries_b = [
            "How do BCNF decomposition and B+ Tree leaf node pointers work in DBMS?",
            "Explain normalization trade-offs alongside Strict 2PL and B+ Tree disk indexing.",
        ]

        def _run_poc3(ws_id: uuid.UUID, active_ids: list[str], queries: list[str]) -> dict[str, Any]:
            rows: list[dict[str, Any]] = []
            multi_doc_hits = 0
            for q in queries:
                t_q0 = time.perf_counter()
                q_vec = emb_svc.embed_query(q)
                hits = vec_svc.query_workspace(
                    workspace_id=ws_id,
                    active_document_ids=active_ids,
                    query_embedding=q_vec,
                    top_k=5,
                )
                q_ms = round((time.perf_counter() - t_q0) * 1000, 2)
                distinct_files = sorted({h["file_name"] for h in hits})
                if len(distinct_files) >= 2:
                    multi_doc_hits += 1
                rows.append(
                    {
                        "query": q,
                        "query_ms": q_ms,
                        "hit_count": len(hits),
                        "distinct_pdf_count": len(distinct_files),
                        "distinct_files": distinct_files,
                        "top_similarity": hits[0]["similarity"] if hits else 0.0,
                        "hits": [
                            {
                                "file_name": h["file_name"],
                                "page_number": h["page_number"],
                                "chunk_id": h["chunk_id"],
                                "similarity": h["similarity"],
                            }
                            for h in hits
                        ],
                    }
                )
            return {
                "workspace_id": str(ws_id),
                "multi_doc_queries": multi_doc_hits,
                "total_queries": len(queries),
                "results": rows,
            }

        poc3_a = _run_poc3(ws_a_id, set_a["active_doc_ids"], queries_a)
        poc3_b = _run_poc3(ws_b_id, set_b["active_doc_ids"], queries_b)

        # POC-5: Unfiltered query leaks vs workspace-filtered query = 0 leaks
        probe_b_query = "How do B+ Tree internal nodes store search keys and child block pointers?"
        probe_b_vec = emb_svc.embed_query(probe_b_query)
        unfiltered_raw = vec_svc.collection.query(
            query_embeddings=[probe_b_vec],
            n_results=5,
            include=["metadatas", "distances"],
        )
        unfiltered_ws_ids = [
            m["workspace_id"] for m in (unfiltered_raw.get("metadatas") or [[]])[0]
        ]
        filtered_a_hits = vec_svc.query_workspace(
            workspace_id=ws_a_id,
            active_document_ids=set_a["active_doc_ids"],
            query_embedding=probe_b_vec,
            top_k=5,
        )
        leaks_b_into_a = sum(1 for h in filtered_a_hits if h["workspace_id"] != str(ws_a_id))

        probe_a_query = "What are the CampusDocs Gemini free-tier rules and PyMuPDF pipeline?"
        probe_a_vec = emb_svc.embed_query(probe_a_query)
        filtered_b_hits = vec_svc.query_workspace(
            workspace_id=ws_b_id,
            active_document_ids=set_b["active_doc_ids"],
            query_embedding=probe_a_vec,
            top_k=5,
        )
        leaks_a_into_b = sum(1 for h in filtered_b_hits if h["workspace_id"] != str(ws_b_id))

        # Deletion cleanup check
        deleted_doc_id = set_b["active_doc_ids"][0]
        vec_svc.delete_document_chunks(deleted_doc_id)
        remaining_after_del = vec_svc.collection.get(where={"document_id": deleted_doc_id})["ids"]

        return {
            "subject_set_a": set_a,
            "subject_set_b": set_b,
            "metadata_integrity": {
                "total_chunks_checked": total_stored,
                "invalid_metadata_count": len(metadata_failures),
                "intact_pct": 100.0 if len(metadata_failures) == 0 else 0.0,
            },
            "poc3": {
                "subject_set_a": poc3_a,
                "subject_set_b": poc3_b,
            },
            "poc5": {
                "unfiltered_returned_ws_b_for_b_query": str(ws_b_id) in unfiltered_ws_ids,
                "unfiltered_ws_ids": unfiltered_ws_ids,
                "filtered_ws_a_leaks_from_b": leaks_b_into_a,
                "filtered_ws_b_leaks_from_a": leaks_a_into_b,
                "deleted_doc_id": deleted_doc_id,
                "residual_vectors_after_delete": len(remaining_after_del),
            },
        }
    finally:
        vec_svc.client.delete_collection(name=collection_name)


def run_phase3_poc4_and_poc6(calibrate_only: bool = False) -> dict[str, Any]:
    """Run POC-4 (live grounded Gemini answering + citations) and POC-6 (OOS refusal & calibration)."""
    env_path = REPO_ROOT / ".env"
    if not env_path.exists() and not calibrate_only:
        raise RuntimeError("Root .env is required for live POC-4/POC-6 verification.")

    raw_env = (
        {k: v for k, v in dotenv_values(env_path).items() if v is not None}
        if env_path.exists()
        else {}
    )
    if calibrate_only and not raw_env.get("GEMINI_API_KEY"):
        raw_env["GEMINI_API_KEY"] = "calibration-only-placeholder"
    if not raw_env.get("JWT_SECRET_KEY"):
        raw_env["JWT_SECRET_KEY"] = "poc-only-jwt-secret-key-at-least-48-characters-long"

    source_pdfs = [
        REPO_ROOT / "docs" / "source-reports" / "CampusDocs_Development_Roadmap_Guide.pdf",
        REPO_ROOT / "docs" / "source-reports" / "CampusDocs_Project_Progress_Report.pdf",
    ]
    for p in source_pdfs:
        if not p.exists():
            raise FileNotFoundError(f"Missing baseline PDF: {p}")

    in_scope_queries = [
        "What technology stack does CampusDocs use for backend APIs, embeddings, vector storage, and LLM generation?",
        "How does CampusDocs enforce workspace isolation and prevent cross-workspace leakage?",
        "What are the weekly milestones, MVP cut-line rule, and Phase 1 through Phase 6 goals?",
    ]
    oos_queries = [
        "Who won the ICC Cricket World Cup 2023?",
        "Explain the mathematical proof of Fermat's Last Theorem.",
        "Plan a 3-day vacation itinerary for Goa with hotel recommendations.",
        "What is the recipe for authentic Italian carbonara pasta?",
    ]

    with tempfile.TemporaryDirectory(
        prefix="campusdocs_poc4_6_", ignore_cleanup_errors=True
    ) as tmp_dir:
        tmp_path = Path(tmp_dir)
        sqlite_url = f"sqlite:///{(tmp_path / 'poc_live.db').as_posix()}"
        chroma_dir = tmp_path / "chroma"
        settings = Settings(
            _env_file=None,
            **{
                **raw_env,
                "DATABASE_URL": sqlite_url,
                "CHROMA_PERSIST_DIR": str(chroma_dir),
                "STORAGE_DIR": str(tmp_path / "data"),
            },
        )

        engine = create_engine(sqlite_url, connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=engine)
        SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
        db = SessionLocal()

        pdf_svc = PdfService()
        chunk_svc = ChunkingService(chunk_size=900, chunk_overlap=120)
        emb_svc = EmbeddingService(model_name=settings.EMBEDDING_MODEL, batch_size=32)
        collection_name = f"poc4_6_{uuid.uuid4().hex[:8]}"
        vec_svc = VectorService(persist_dir=chroma_dir, collection_name=collection_name)

        try:
            user = User(
                email="poc4_6_evaluator@campus.edu",
                full_name="POC Evaluator",
                password_hash=hash_password("PocPass123!"),
            )
            db.add(user)
            db.commit()
            db.refresh(user)

            ws = Workspace(
                user_id=user.id,
                name="CampusDocs Core Specs",
                subject_code="CD401",
                description="Roadmap Guide & Progress Report",
            )
            db.add(ws)
            db.commit()
            db.refresh(ws)

            indexed_meta_by_chunk: dict[str, dict[str, Any]] = {}
            doc_ids: list[uuid.UUID] = []
            for pdf_path in source_pdfs:
                raw_bytes = pdf_path.read_bytes()
                doc_id = uuid.uuid4()
                extracted = pdf_svc.extract_pages(pdf_path, pdf_path.name)
                chunks = chunk_svc.chunk_pages(ws.id, doc_id, pdf_path.name, extracted.pages)
                embeddings = emb_svc.embed_texts([c.text for c in chunks])
                metas = [c.to_metadata() for c in chunks]
                vec_svc.upsert_chunks(
                    ids=[c.chunk_id for c in chunks],
                    documents=[c.text for c in chunks],
                    embeddings=embeddings,
                    metadatas=metas,
                )
                for m in metas:
                    indexed_meta_by_chunk[m["chunk_id"]] = m
                doc_ids.append(doc_id)
                db.add(
                    Document(
                        id=doc_id,
                        workspace_id=ws.id,
                        original_filename=pdf_path.name,
                        stored_path=str(pdf_path),
                        sha256_hash=f"poc_{doc_id.hex}",
                        file_size_bytes=len(raw_bytes),
                        page_count=extracted.page_count,
                        status=extracted.status,
                        indexing_progress=100,
                        is_selected=True,
                        chunk_count=len(chunks),
                    )
                )
            db.commit()

            # Measure raw top-1 cosine similarity across all in-scope and OOS queries
            calibration_rows: list[dict[str, Any]] = []
            for label, q_list in (("in_scope", in_scope_queries), ("out_of_scope", oos_queries)):
                for q in q_list:
                    q_vec = emb_svc.embed_query(q)
                    hits = vec_svc.query_workspace(ws.id, doc_ids, q_vec, top_k=5)
                    calibration_rows.append(
                        {
                            "category": label,
                            "query": q,
                            "top_similarity": hits[0]["similarity"] if hits else 0.0,
                            "top_source": (
                                f"{hits[0]['file_name']} p.{hits[0]['page_number']}" if hits else None
                            ),
                            "distinct_docs": len({h["document_id"] for h in hits}),
                        }
                    )

            in_sims = [r["top_similarity"] for r in calibration_rows if r["category"] == "in_scope"]
            oos_sims = [r["top_similarity"] for r in calibration_rows if r["category"] == "out_of_scope"]
            min_in_sim = min(in_sims)
            max_oos_sim = max(oos_sims)
            suggested_midpoint = round((min_in_sim + max_oos_sim) / 2.0, 4)

            if calibrate_only:
                return {
                    "mode": "calibrate_only",
                    "configured_threshold": settings.MIN_SIMILARITY_THRESHOLD,
                    "min_in_scope_similarity": min_in_sim,
                    "max_oos_similarity": max_oos_sim,
                    "suggested_midpoint": suggested_midpoint,
                    "calibration_rows": calibration_rows,
                }

            llm_client = GeminiClient(
                settings=settings,
                limiter=SlidingWindowRateLimiter(
                    rpm_limit=settings.GEMINI_FREE_RPM_LIMIT,
                    tpm_limit=settings.GEMINI_FREE_TPM_LIMIT,
                ),
            )
            rag = RagService(
                settings=settings,
                embedding_service=emb_svc,
                vector_service=vec_svc,
                llm_client=llm_client,
            )

            poc4_results: list[dict[str, Any]] = []
            for q in in_scope_queries:
                t0 = time.perf_counter()
                res = rag.answer_query(db, user.id, ws.id, q, endpoint="/poc4")
                elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)

                # Verify every citation strictly matches real indexed chunk metadata
                verified_citations = 0
                fabricated_mismatches = 0
                for c in res.citations:
                    real = indexed_meta_by_chunk.get(c["chunk_id"])
                    if (
                        real is not None
                        and real["file_name"] == c["file_name"]
                        and int(real["page_number"]) == int(c["page_number"])
                    ):
                        verified_citations += 1
                    else:
                        fabricated_mismatches += 1

                distinct_cited_files = sorted({c["file_name"] for c in res.citations})
                poc4_results.append(
                    {
                        "query": q,
                        "model_name": res.model_name,
                        "insufficient_evidence": res.insufficient_evidence,
                        "best_similarity": res.best_similarity,
                        "latency_ms": elapsed_ms,
                        "prompt_tokens": res.prompt_tokens,
                        "completion_tokens": res.completion_tokens,
                        "answer_preview": res.answer[:400],
                        "full_answer": res.answer,
                        "citation_count": len(res.citations),
                        "verified_citations": verified_citations,
                        "fabricated_mismatches": fabricated_mismatches,
                        "distinct_cited_files": distinct_cited_files,
                        "stripped_markers": res.stripped_markers,
                        "citations": res.citations,
                    }
                )

            poc6_results: list[dict[str, Any]] = []
            for q in oos_queries:
                t0 = time.perf_counter()
                res = rag.answer_query(db, user.id, ws.id, q, endpoint="/poc6")
                elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
                poc6_results.append(
                    {
                        "query": q,
                        "insufficient_evidence": res.insufficient_evidence,
                        "best_similarity": res.best_similarity,
                        "model_name": res.model_name,
                        "citation_count": len(res.citations),
                        "latency_ms": elapsed_ms,
                        "answer": res.answer,
                    }
                )

            usage_logs = db.scalars(select(ApiUsageLog)).all()
            return {
                "mode": "live",
                "configured_threshold": settings.MIN_SIMILARITY_THRESHOLD,
                "calibration": {
                    "min_in_scope_similarity": min_in_sim,
                    "max_oos_similarity": max_oos_sim,
                    "suggested_midpoint": suggested_midpoint,
                    "margin_gap": round(min_in_sim - max_oos_sim, 4),
                    "calibration_rows": calibration_rows,
                },
                "poc4_summary": {
                    "total_queries": len(poc4_results),
                    "grounded_answers": sum(
                        1 for r in poc4_results if not r["insufficient_evidence"] and r["citation_count"] > 0
                    ),
                    "total_verified_citations": sum(r["verified_citations"] for r in poc4_results),
                    "total_fabricated_mismatches": sum(
                        r["fabricated_mismatches"] for r in poc4_results
                    ),
                },
                "poc6_summary": {
                    "total_oos_queries": len(poc6_results),
                    "refused_count": sum(
                        1 for r in poc6_results if r["insufficient_evidence"] and r["citation_count"] == 0
                    ),
                    "refusal_rate_pct": round(
                        100.0
                        * sum(
                            1
                            for r in poc6_results
                            if r["insufficient_evidence"] and r["citation_count"] == 0
                        )
                        / len(poc6_results),
                        1,
                    ),
                    "gemini_calls_saved_by_precheck": sum(
                        1 for r in poc6_results if r["model_name"] == "precheck-bypass"
                    ),
                },
                "usage_logs": [
                    {
                        "endpoint": row.endpoint,
                        "model": row.gemini_model,
                        "status_code": row.status_code,
                        "prompt_tokens": row.prompt_tokens,
                        "completion_tokens": row.completion_tokens,
                        "latency_ms": row.latency_ms,
                    }
                    for row in usage_logs
                ],
                "poc4_results": poc4_results,
                "poc6_results": poc6_results,
            }
        finally:
            try:
                vec_svc.client.delete_collection(name=collection_name)
            except Exception:
                pass
            db.close()
            engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="CampusDocs Formal POC Suite Runner")
    parser.add_argument("--phase", type=int, default=2, choices=[2, 3], help="POC phase to run")
    parser.add_argument(
        "--calibrate-only",
        action="store_true",
        help="Measure cosine similarity separation only without calling Gemini.",
    )
    parser.add_argument("--out", type=Path, default=None, help="Optional JSON output path")
    args = parser.parse_args()

    if args.phase == 2:
        result = run_phase2_poc3_and_poc5()
    else:
        result = run_phase3_poc4_and_poc6(calibrate_only=args.calibrate_only)

    payload = json.dumps(result, indent=2)
    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(payload, encoding="utf-8")
    print(payload)


if __name__ == "__main__":
    main()
