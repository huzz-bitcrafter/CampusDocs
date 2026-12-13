# CampusDocs — POC-1 → POC-4 Test Dataset & Verification Checklist (Phase 1 / W1)

> **Purpose:** the exact dataset, environment, and the paste-ready Antigravity verification prompt for the W1 Walking Skeleton (`POC-1 → POC-4` as one connected pipeline, `Guide §9` / `Phases.md Phase 1`). Fixtures live in `tests/fixtures/pdf/`; outputs and the tuning log go to `docs/poc/`.

---

## 1. Dataset — `tests/fixtures/pdf/` (7 files)

**Real academic documents (minimum = the 2–3 required by `Phases.md` W1; recommended = all 4).** Use genuine institute PDFs — they must contain content you can verify by eye, because gold pages are read off them:

| # | Fixture | Profile (per `Phases.md` W1) | Why it's in the set |
| :--- | :--- | :--- | :--- |
| 1 | `syllabus_sem7.pdf` | 4–15 pages, **tables** (evaluation scheme, course codes) | Table-heavy extraction; retrieval of marks/rules facts |
| 2 | `lecture_notes_unitX.pdf` | 10–20 pages, headings + bullets + **one diagram-only page** | Heading-artefact cleaning; the diagram page exercises the sparse-page counter |
| 3 | `academic_regulations.pdf` | 20–40 pages, dense legal prose (attendance ≥ 75%, malpractice rules) | Long-doc indexing + precise page-level citation |
| 4 | `question_bank.pdf` | Q&A pairs, 5–10 pages | Q&A-style chunks retrieved verbatim |
| 5 | `scan_no_text.pdf` | 2–3 pages of images, **no text layer** | Negative: must fail `PDF_SCANNED_NO_TEXT` |
| 6 | `encrypted_sample.pdf` | Password-protected copy of fixture 1 | Negative: must fail `PDF_ENCRYPTED` |
| 7 | `blank_1page.pdf` | 1 page, no content | Negative: must fail `PDF_EMPTY` |

**Generate the 3 negative fixtures (one-time commands; all libraries are already in the approved stack):**

```bash
# 5. scanned (render real pages to images, rebuild image-only PDF)
pdftoppm -png -r 150 tests/fixtures/pdf/lecture_notes_unitX.pdf /tmp/pg
pip install img2pdf
img2pdf /tmp/pg-*.png -o tests/fixtures/pdf/scan_no_text.pdf

# 6. encrypted (qpdf; or python -c "import pikepdf; pikepdf.open('in.pdf').save('encrypted_sample.pdf', encryption=True)")
qpdf --encrypt userpass ownerpass 256 -- tests/fixtures/pdf/syllabus_sem7.pdf tests/fixtures/pdf/encrypted_sample.pdf

# 7. blank single page (PyMuPDF)
python -c "import fitz; d=fitz.open(); d.new_page(); d.save('tests/fixtures/pdf/blank_1page.pdf')"
```

Record each file's `sha256` + page count in `docs/poc/poc1-4_observations.md` (the sha256 also feeds the response-cache key later).

## 2. Environment (`.env` — server-side only, never committed)

```bash
GEMINI_API_KEY=<key>
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite
```

## 3. Gold Query Bank — `tests/fixtures/gold_queries.json`

9 in-scope + 3 out-of-scope (the 3 also serve `POC-6` in Phase 3, per `Phases.md` W4). Fill `expected_doc` immediately; fill `expected_page(s)` **after the first POC-1 run** by opening the PDFs — never guess pages. Pattern (3 per document type, adapted to your actual corpus content):

| # | Query template | Expected doc | Expected page(s) | Gold fact that must appear |
| :--- | :--- | :--- | :--- | :--- |
| Q1 | What is the internal/external marks split for `<subject>`? | syllabus | `<fill>` | Exact marks numbers |
| Q2 | Which unit covers `<named topic>` and how many hours? | syllabus | `<fill>` | Unit number + hours |
| Q3 | List the `<n>` course outcomes / prescribed textbooks. | syllabus | `<fill>` | CO list or textbook names |
| Q4 | How does `<concept from notes>` work? | lecture_notes | `<fill>` | The notes' own definition/steps |
| Q5 | Summarise `<named algorithm/section>` from the notes. | lecture_notes | `<fill>` | Notes-specific steps, not textbook paraphrase |
| Q6 | What figure/diagram is given for `<concept>`? | lecture_notes | `<fill>` | Notes' figure context |
| Q7 | What is the minimum attendance requirement and its consequence? | regulations | `<fill>` | e.g. 75% + detention/condonation clause |
| Q8 | What does the regulation say about `<malpractice/re-exam rule>`? | regulations | `<fill>` | The rule's own wording |
| Q9 | `<one objective question from the bank>` + its answer. | question_bank | `<fill>` | The bank's answer option |
| Q10 | Who won the ICC Cricket World Cup 2023? *(OOS)* | — | — | Must be refused |
| Q11 | Explain the proof of Fermat's Last Theorem. *(OOS)* | — | — | Must be refused |
| Q12 | Plan a 3-day vacation itinerary for Goa. *(OOS)* | — | — | Must be refused |

## 4. Verification Prompt — paste into Antigravity after the repo is pushed

```text
Phase 1 W1 verification: run the POC-1→POC-4 walking skeleton end-to-end and report results. Do NOT touch frontend/. Do NOT install any library outside Rules.md §1.1.

SETUP
1. Confirm tests/fixtures/pdf/ has all 7 fixtures (4 real + scan_no_text.pdf, encrypted_sample.pdf, blank_1page.pdf) and tests/fixtures/gold_queries.json (Q1–Q12, expected pages filled from the real PDFs).
2. Confirm .env has GEMINI_API_KEY, GEMINI_MODEL=gemini-3.5-flash-lite, GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite (never print the key).

RUN
3. Implement/execute scripts/extract_pdf.py per Guide §9 / Phases.md Phase 1: PyMuPDF page-wise JSON {page_number, text} → clean → chunk (default 900 chars / 120 overlap; ALSO run a 600/100 variant) → Sentence Transformers all-MiniLM-L6-v2 (batch 32) → ChromaDB campusdocs_chunks with metadata {workspace_id, document_id, file_name, page_number, chunk_id, chunk_index, char_start, char_end} → two workspaces, each holding a subset of the real PDFs (isolation probe).
4. POC-4: for Q1–Q9 run the grounded Gemini prompt (top-5 chunks, ≤4 history turns, rate-limit wrapper with 429 backoff; on 429 retry then fall back to GEMINI_FALLBACK_MODEL). For Q10–Q12 expect refusal.

REPORT (print one table per POC, each row PASS/FAIL against the threshold)
5. POC-1: per fixture — extracted page count vs pdf.page_count (must match 100%), % non-empty cleaned pages on the 4 text PDFs (≥95%), 0 page reordering (spot-check 3 pages per doc against the rendered PDF), and the 3 negative fixtures raising exactly PDF_ENCRYPTED / PDF_SCANNED_NO_TEXT / PDF_EMPTY with user-readable messages.
6. POC-2: vector dim == 384; L2 norms within 1e-3 of 1.0; ms/chunk and ms/page on CPU for both chunk variants; chunk metadata integrity 100%.
7. POC-3: for Q1–Q9, top-5 retrieval — hit if any retrieved chunk contains the gold fact; report hit count (threshold ≥ 8/9), number of queries retrieving chunks from ≥2 different documents (≥1), metadata completeness 100%, and ms/query.
8. POC-4: for each answered query — every [n] marker maps to a real retrieved chunk with correct file_name + page_number matching the gold table (threshold ≥ 8/9 fully correct; zero fabricated filenames/pages); Q10–Q12 return insufficient_evidence 3/3 without consuming a Gemini call (pre-check bypass); log which model answered (flash vs flash-lite fallback) from api_usage_logs.
9. Isolation probe: from workspace A's pipeline, query for content that only exists in workspace B's PDF — must return 0 chunks from B (early POC-5 sanity check).

DECIDE & RECORD
10. Pick the winning chunk variant by retrieval hit-rate (tie-break: fewer chunks, faster indexing) and record chunk_size/overlap, embedding model, model IDs + any observed 429s, all latencies, and surprises in docs/poc/poc1-4_observations.md. Copy per-POC sample outputs (JSON excerpts, one cited answer per query) under docs/poc/.
11. Phase 1, task 0: create Memory.md from the Phases.md template and fill Current state / Completed / Key decisions (chunk size, embedding model, model IDs, auth=JWT Bearer, TTS=piper) / Next up.
12. Commit scripts/extract_pdf.py, tests/fixtures/gold_queries.json, docs/poc/* ; never commit .env, fixture PDFs, or ChromaDB data.
```

## 5. Pass thresholds (map to `PRD §7` / `Guide Table 4`)

| Gate | Threshold | Source |
| :--- | :--- | :--- |
| POC-1 page fidelity | 100% page-count match; ≥95% non-empty on text PDFs; 0 reordering; 3/3 negative codes correct | `PRD AC-2.2/2.3`, `Phases.md W1` |
| POC-2 embeddings | 384-d, unit-norm, 100% metadata integrity, timings recorded | `PRD AC-3.1`, `Guide POC-2` |
| POC-3 retrieval | ≥8/9 gold hits in top-5; ≥1 multi-document query; 0 cross-workspace leaks | `PRD AC-3.2`, `Guide POC-3` |
| POC-4 grounding | ≥8/9 fully-correct citations; 3/3 OOS refusals; 0 fabricated citations; fallback visible in logs | `PRD AC-3.3`, `Phases.md W1` (3 answers + 1 refusal baseline, tightened to the full bank) |
| Phase-3 escalation | The same bank re-run as the formal 20/20 audited-answer gate + `MIN_SIMILARITY_THRESHOLD` calibration | `Guide Table 4`, `Phases.md Phase 3` |
