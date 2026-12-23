"""Production RAG orchestration, CitationValidator, and evidence-refusal gate (Phases.md W4-W5)."""

from __future__ import annotations

import logging
import re
import threading
import uuid
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError
from app.db.models import Document
from app.services.embedding_service import EmbeddingService, get_shared_embedding_service
from app.services.llm_service import (
    SYSTEM_GROUNDED_INSTRUCTION,
    GeminiClient,
    build_grounded_prompt,
    compute_query_cache_key,
)
from app.services.vector_service import (
    ACTIVE_DOCUMENT_STATUSES,
    retrieval_options,
    source_signature,
    DEFAULT_TOP_K,
    VectorService,
    get_shared_vector_service,
)

logger = logging.getLogger("campusdocs.rag")

INSUFFICIENT_EVIDENCE_MESSAGE = (
    "Not covered in your selected workspace sources. CampusDocs found insufficient supporting "
    "evidence in the active sources to answer this question without speculating."
)

_ACTION_INSTRUCTIONS: dict[str, str] = {
    "Explain": (
        "The student highlighted a passage and requested an Explanation. "
        "Break down the concept clearly step-by-step using ONLY facts supported by the numbered <sources>."
    ),
    "Summarise": (
        "The student highlighted a passage and requested a Summary. "
        "Provide a concise, accurate summary grounded strictly in the numbered <sources>."
    ),
    "Key Points": (
        "The student highlighted a passage and requested Key Points. "
        "Provide crisp bullet-point exam takeaways grounded strictly in the numbered <sources>."
    ),
}

_OVERVIEW_QUERY_RE = re.compile(
    r"\b("
    r"summarize|summarise|summary|overview|syllabus|high[- ]?yield|"
    r"key formulas?|formulas? and definitions?|definitions? and (?:exact )?page citations?|"
    r"exam concepts?|exam definitions?|conceptual mistakes?|viva questions?|main concepts?"
    r")\b",
    re.IGNORECASE,
)


def _is_overview_query(question: str) -> bool:
    return bool(_OVERVIEW_QUERY_RE.search(question or ""))


def _doc_stem_keywords(docs: list[Document]) -> str:
    tokens: list[str] = []
    for doc in docs[:6]:
        stem = re.sub(r"[^A-Za-z0-9]+", " ", doc.original_filename.rsplit(".", 1)[0]).strip()
        if stem:
            tokens.append(stem)
    return " ".join(tokens)


@dataclass
class CitationValidationResult:
    answer: str
    citations: list[dict[str, Any]]
    insufficient_evidence: bool
    stripped_markers: list[int] = field(default_factory=list)


@dataclass
class RagQueryResult:
    answer: str
    citations: list[dict[str, Any]]
    insufficient_evidence: bool
    cached: bool
    model_name: str
    prompt_tokens: int
    completion_tokens: int
    query_cache_key: str
    best_similarity: float
    stripped_markers: list[int] = field(default_factory=list)


def _normalize_grouped_citations(text: str) -> str:
    """Expand comma-separated citation brackets like [1, 2] into [1][2] cleanly."""
    def _expand(match: re.Match[str]) -> str:
        nums = [part.strip() for part in match.group(1).split(",") if part.strip().isdigit()]
        return "".join(f"[{n}]" for n in nums)

    return re.sub(r"\[(\d+(?:\s*,\s*\d+)+)\]", _expand, text)


def _clean_after_marker_strip(text: str) -> str:
    text = re.sub(r"[ \t]+([.,;:!?])", r"\1", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


class CitationValidator:
    """Deterministically validates every [n] marker against retrieved ChromaDB chunk metadata."""

    def validate(
        self,
        raw_answer: str,
        retrieved_chunks: list[dict[str, Any]],
        *,
        require_citations: bool = True,
    ) -> CitationValidationResult:
        text = (raw_answer or "").strip()
        upper = text.upper()
        if (
            not text
            or upper.startswith("INSUFFICIENT_EVIDENCE")
            or "INSUFFICIENT_EVIDENCE" in upper
        ):
            return CitationValidationResult(
                answer=INSUFFICIENT_EVIDENCE_MESSAGE,
                citations=[],
                insufficient_evidence=True,
                stripped_markers=[],
            )

        normalized = _normalize_grouped_citations(text)
        max_idx = len(retrieved_chunks)
        valid_indices: list[int] = []
        stripped_markers: list[int] = []

        def _replace_marker(match: re.Match[str]) -> str:
            idx = int(match.group(1))
            if 1 <= idx <= max_idx:
                if idx not in valid_indices:
                    valid_indices.append(idx)
                return f"[{idx}]"
            stripped_markers.append(idx)
            return ""

        cleaned = re.sub(r"\[(\d+)\]", _replace_marker, normalized)
        cleaned = _clean_after_marker_strip(cleaned)

        if stripped_markers:
            logger.warning(
                "CitationValidator stripped invalid citation markers=%s (max_idx=%d)",
                stripped_markers,
                max_idx,
            )

        citations: list[dict[str, Any]] = []
        for idx in valid_indices:
            chunk = retrieved_chunks[idx - 1]
            citations.append(
                {
                    "index": idx,
                    "document_id": str(chunk["document_id"]),
                    "file_name": str(chunk["file_name"]),
                    "page_number": int(chunk["page_number"]),
                    "chunk_id": str(chunk["chunk_id"]),
                    **{k: chunk[k] for k in ("source_type", "start_sec", "end_sec") if k in chunk},
                    "excerpt": str(chunk["excerpt"])[:240],
                    "score": float(chunk.get("score", chunk.get("similarity", 0.0))),
                }
            )

        if require_citations and not citations:
            return CitationValidationResult(
                answer=INSUFFICIENT_EVIDENCE_MESSAGE,
                citations=[],
                insufficient_evidence=True,
                stripped_markers=stripped_markers,
            )

        return CitationValidationResult(
            answer=cleaned,
            citations=citations,
            insufficient_evidence=False,
            stripped_markers=stripped_markers,
        )


_PROCESS_RAG_CACHE: OrderedDict[tuple[str, str], tuple[str, list[dict[str, Any]], bool, str]] = (
    OrderedDict()
)
_PROCESS_RAG_CACHE_LOCK = threading.Lock()
_MAX_PROCESS_RAG_CACHE = 256


def _cache_get(store_key: str, cache_key: str) -> tuple[str, list[dict[str, Any]], bool, str] | None:
    key = (store_key, cache_key)
    with _PROCESS_RAG_CACHE_LOCK:
        entry = _PROCESS_RAG_CACHE.get(key)
        if entry is not None:
            _PROCESS_RAG_CACHE.move_to_end(key)
        return entry


def _cache_put(
    store_key: str,
    cache_key: str,
    answer: str,
    citations: list[dict[str, Any]],
    insufficient_evidence: bool,
    model_name: str,
) -> None:
    key = (store_key, cache_key)
    with _PROCESS_RAG_CACHE_LOCK:
        _PROCESS_RAG_CACHE[key] = (
            answer,
            list(citations),
            insufficient_evidence,
            model_name,
        )
        _PROCESS_RAG_CACHE.move_to_end(key)
        while len(_PROCESS_RAG_CACHE) > _MAX_PROCESS_RAG_CACHE:
            _PROCESS_RAG_CACHE.popitem(last=False)


class RagService:
    """Orchestrates workspace-scoped retrieval, threshold refusal, Gemini answering, and citation check."""

    def __init__(
        self,
        settings: Settings,
        embedding_service: EmbeddingService | None = None,
        vector_service: VectorService | None = None,
        llm_client: GeminiClient | None = None,
        citation_validator: CitationValidator | None = None,
    ) -> None:
        self.settings = settings
        self.embedding_service = embedding_service or get_shared_embedding_service(
            settings.EMBEDDING_MODEL
        )
        self.vector_service = vector_service or get_shared_vector_service(settings.chroma_root)
        self.llm_client = llm_client
        self.citation_validator = citation_validator or CitationValidator()

    def _get_llm_client(self) -> GeminiClient:
        if self.llm_client is None:
            self.llm_client = GeminiClient(self.settings)
        return self.llm_client

    def _get_active_documents(self, db: Session, workspace_id: uuid.UUID) -> list[Document]:
        docs = db.scalars(
            select(Document)
            .where(
                Document.workspace_id == workspace_id,
                Document.status.in_(ACTIVE_DOCUMENT_STATUSES),
                Document.is_selected.is_(True),
            )
            .order_by(Document.created_at.asc())
        ).all()
        if not docs:
            raise AppError(
                code="NO_ACTIVE_SOURCES",
                message=(
                    "No active sources are selected in this workspace. "
                    "Select at least one indexed source to run a grounded query."
                ),
                status_code=400,
            )
        return list(docs)

    def answer_query(
        self,
        db: Session,
        user_id: uuid.UUID,
        workspace_id: uuid.UUID,
        question: str,
        *,
        history: list[dict[str, str]] | None = None,
        history_loader: Callable[[], list[dict[str, str]]] | None = None,
        selected_context: dict[str, Any] | None = None,
        endpoint: str = "/query",
    ) -> RagQueryResult:
        active_docs = self._get_active_documents(db, workspace_id)
        doc_signatures = [source_signature(d) for d in active_docs]
        cache_key = compute_query_cache_key(
            workspace_id=workspace_id,
            active_doc_signatures=doc_signatures,
            question=question,
            selected_context=selected_context,
        )
        store_key = str(self.vector_service.persist_dir.resolve())

        mem_hit = _cache_get(store_key, cache_key)
        if mem_hit is not None:
            ans, cites, insuff, model_name = mem_hit
            return RagQueryResult(
                answer=ans,
                citations=list(cites),
                insufficient_evidence=insuff,
                cached=True,
                model_name=model_name,
                prompt_tokens=0,
                completion_tokens=0,
                query_cache_key=cache_key,
                best_similarity=1.0,
            )

        # Check deterministic DB response cache before running embeddings or Gemini
        if self.llm_client is not None:
            cached_msg = self.llm_client.lookup_cached_message(db, workspace_id, cache_key)
        else:
            # Query cache directly without instantiating live Gemini transport on cache hits
            cached_msg = GeminiClient(
                self.settings,
                transport=lambda *a, **kw: None,  # type: ignore[arg-type,return-value]
            ).lookup_cached_message(db, workspace_id, cache_key)

        if cached_msg is not None:
            cites = list(cached_msg.citations_json or [])
            insuff = bool(cached_msg.insufficient_evidence)
            model_name = cached_msg.model_name or self.settings.GEMINI_MODEL
            _cache_put(store_key, cache_key, cached_msg.content, cites, insuff, model_name)
            return RagQueryResult(
                answer=cached_msg.content,
                citations=cites,
                insufficient_evidence=insuff,
                cached=True,
                model_name=model_name,
                prompt_tokens=0,
                completion_tokens=0,
                query_cache_key=cache_key,
                best_similarity=1.0,
            )

        resolved_history = history if history is not None else (history_loader() if history_loader else None)

        is_overview = _is_overview_query(question) and not (
            selected_context and selected_context.get("excerpt")
        )
        retrieval_query = question.strip()
        if selected_context and selected_context.get("excerpt"):
            retrieval_query = f"{retrieval_query} {str(selected_context['excerpt']).strip()}".strip()
        elif is_overview:
            # Anchor workspace-overview prompts (formulas, summary, viva) to active source subjects
            # so dense retrieval surfaces core definitions rather than failing vocabulary mismatch.
            doc_hints = _doc_stem_keywords(active_docs)
            retrieval_query = f"{retrieval_query} {doc_hints} formulas definitions equations theorems concepts".strip()

        q_embedding = self.embedding_service.embed_query(retrieval_query)
        hits = self.vector_service.query_workspace(
            workspace_id=workspace_id,
            active_document_ids=[d.id for d in active_docs],
            query_embedding=q_embedding,
            top_k=DEFAULT_TOP_K,
            **retrieval_options(active_docs),
        )

        best_similarity = float(hits[0]["similarity"]) if hits else 0.0
        if not hits or (best_similarity < self.settings.MIN_SIMILARITY_THRESHOLD and not is_overview):
            return RagQueryResult(
                answer=INSUFFICIENT_EVIDENCE_MESSAGE,
                citations=[],
                insufficient_evidence=True,
                cached=False,
                model_name="precheck-bypass",
                prompt_tokens=0,
                completion_tokens=0,
                query_cache_key=cache_key,
                best_similarity=best_similarity,
            )

        prompt, capped_chunks = build_grounded_prompt(
            question=question,
            chunks=hits,
            history=resolved_history,
            selected_context=selected_context,
            max_context_chars=self.settings.MAX_CONTEXT_CHARS,
            max_history_turns=self.settings.MAX_HISTORY_TURNS,
        )

        system_instruction = SYSTEM_GROUNDED_INSTRUCTION
        if selected_context and selected_context.get("action") in _ACTION_INSTRUCTIONS:
            system_instruction = (
                f"{SYSTEM_GROUNDED_INSTRUCTION} "
                f"{_ACTION_INSTRUCTIONS[str(selected_context['action'])]}"
            )

        llm_client = self._get_llm_client()
        llm_res = llm_client.generate_grounded_answer(
            prompt,
            system_instruction=system_instruction,
            db=db,
            user_id=user_id,
            workspace_id=workspace_id,
            endpoint=endpoint,
            cache_key=None,
        )

        validated = self.citation_validator.validate(llm_res.text, capped_chunks)
        _cache_put(
            store_key,
            cache_key,
            validated.answer,
            validated.citations,
            validated.insufficient_evidence,
            llm_res.model_name,
        )
        return RagQueryResult(
            answer=validated.answer,
            citations=validated.citations,
            insufficient_evidence=validated.insufficient_evidence,
            cached=False,
            model_name=llm_res.model_name,
            prompt_tokens=llm_res.prompt_tokens,
            completion_tokens=llm_res.completion_tokens,
            query_cache_key=cache_key,
            best_similarity=best_similarity,
            stripped_markers=validated.stripped_markers,
        )
