"""Retrieval must apply scope before scoring and keep transcript timestamps in citations."""

from uuid import uuid4

from app.db.models import Document
from app.services.rag_service import CitationValidator
from app.services.vector_service import VectorService, retrieval_options, source_signature


def test_time_and_page_limits_precede_ranking_and_do_not_expand_ownership(tmp_path):
    store = VectorService(tmp_path, collection_name="source_ranges")
    wid, other = str(uuid4()), str(uuid4())
    video = Document(id=uuid4(), sha256_hash="a", display_name="Lecture",
                     scope_range_json={"start_sec": 10, "end_sec": 20})
    pdf = Document(id=uuid4(), sha256_hash="b", scope_range_json={"page_start": 2, "page_end": 2})
    free = Document(id=uuid4(), sha256_hash="c")
    first = source_signature(video)
    meta = []
    for owner, doc, page in [
        (wid, video, 1), (wid, video, 2), (wid, video, 3), (other, video, 2),
        (wid, pdf, 1), (wid, pdf, 2), (wid, free, 9),
    ]:
        row = dict(workspace_id=owner, document_id=str(doc.id), page_number=page,
                   file_name="original", chunk_id=str(uuid4()), chunk_index=0, char_start=0, char_end=6)
        if doc is video:
            row.update(source_type="youtube", start_sec=float((page - 1) * 10), end_sec=float(page * 10))
        meta.append(row)
    store.upsert_chunks(
        ids=[m["chunk_id"] for m in meta], documents=["sample"] * len(meta),
        embeddings=[[0.9, 0.1] if m["page_number"] == 2 else [1.0, 0.0] for m in meta], metadatas=meta,
    )
    hits = store.query_workspace(wid, [video.id], [1.0, 0.0], top_k=1, **retrieval_options([video]))
    assert len(hits) == 1 and hits[0]["chunk_id"] == meta[1]["chunk_id"]
    result = CitationValidator().validate("The lecture covers this [1].", hits)
    cite = result.citations[0]
    assert cite["file_name"] == "Lecture" and cite["source_type"] == "youtube"
    assert cite["start_sec"] == 10 and cite["end_sec"] == 20
    docs = [video, pdf, free]
    hits = store.query_workspace(wid, [doc.id for doc in docs], [1.0, 0.0], **retrieval_options(docs))
    assert {hit["chunk_id"] for hit in hits} == {meta[i]["chunk_id"] for i in (1, 5, 6)}
    video.scope_range_json = {"start_sec": 5, "end_sec": 6}
    assert source_signature(video) != first
    partial = store.query_workspace(wid, [video.id], [1.0, 0.0], **retrieval_options([video]))
    assert [hit["page_number"] for hit in partial] == [1]
    second = source_signature(video)
    video.display_name = "Updated"
    assert source_signature(video) != second
    assert source_signature(free) == f"{free.id}:c"


def test_transcript_segments_chunk_into_overlapping_anchored_windows():
    from app.db.models import SourceSegment
    from app.services.ingestion_service import _chunk_transcript_segments

    wid, did = uuid4(), uuid4()
    segments = [
        SourceSegment(
            workspace_id=wid,
            document_id=did,
            segment_kind="transcript",
            sort_order=i,
            start_sec=float(i * 10),
            end_sec=float((i + 1) * 10),
            text=f"Cue {i}: linear equations and row picture geometry in the plane.",
        )
        for i in range(25)
    ]
    chunks, timing = _chunk_transcript_segments(wid, did, "lecture.txt", segments)
    assert 1 < len(chunks) < len(segments)
    for chunk in chunks:
        meta = timing[chunk.chunk_id]
        anchor = segments[chunk.page_number - 1]
        assert meta["start_sec"] == anchor.start_sec
        assert meta["end_sec"] > meta["start_sec"]
        assert "row picture geometry" in chunk.text
    assert timing[chunks[0].chunk_id]["start_sec"] == 0.0
    assert timing[chunks[-1].chunk_id]["end_sec"] == 250.0
    # Adjacent windows overlap so context spanning a boundary stays intact.
    assert timing[chunks[1].chunk_id]["start_sec"] < timing[chunks[0].chunk_id]["end_sec"]
