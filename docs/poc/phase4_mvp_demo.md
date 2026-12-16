# CampusDocs — Phase 4 W6-Exit MVP Demo Checkpoint (`T8`)

> **Date:** 2026-12-14  
> **Branch:** `phase4/mvp-demo`  
> **Environment:** Live FastAPI (`http://127.0.0.1:8000`, `uvicorn`) + Vite React 19 (`http://localhost:3000`, `VITE_USE_MOCK_API="false"`) + PostgreSQL (`alembic` head `cece6c217eb6`) + ChromaDB (`campusdocs_chunks`) + Gemini (`gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`)  
> **Verification Modes:** Full ordered live HTTP/DB/Chroma E2E run (`t8_demo_and_baselines.py` on disposable user `6d91a5e4-c24c-4e46-ba10-84159e5c658f`, leaving seeded student workspaces untouched) **+** interactive live Chrome QA traces (`T2–T7`)

---

## W6-Exit Checklist (Phases.md)

| # | Checkpoint Requirement | Live Verification Result | Observed Evidence |
| :--- | :--- | :--- | :--- |
| **1** | **Register / login** | **PASS** | `POST /api/v1/auth/register` → `201 Created` (`1,861.9 ms`), JWT persisted cleanly; verified in Chrome `AuthPage` (`T2`, `62a7016`), duplicate email `409`, wrong password `401`, invalid token auto-redirect |
| **2** | **Create two subject workspaces** | **PASS** | Created `W6 Computer Networks` (`CS302`, `d349e5fb-2304-4948-9700-b07c9b0bd96b`) & `W6 ECE Signals` (`EC401`, `f843a35a-2ed4-46c3-b5a3-1b8d0946e963`); verified all 8 `WorkspaceIconKey` styles, cover uploads, Featured cards & customization in Chrome (`T3`) |
| **3** | **Upload multi-page PDFs (and reject encrypted / scanned PDFs)** | **PASS** | Indexed `Unit3_TCP.pdf` (`8p`, `9 chunks`), `Lecture06_CongestionControl.pdf` (`6p`, `6 chunks`), `ECE401_Communication_Microprocessors.pdf` (`2p`, `2 chunks`), `CampusDocs_Development_Roadmap_Guide.pdf` (`15p`, `42 chunks`) → `ready`; `encrypted_sample.pdf` → `failed` (`PDF_ENCRYPTED`); `scan_no_text.pdf` → `failed` (`PDF_SCANNED_NO_TEXT`); Chrome badges & sync `202` rejections verified (`T4`) |
| **4** | **Toggle active sources** | **PASS** | Deselected `Lecture06_CongestionControl.pdf` (`PATCH .../documents/{id}` `{is_selected: false}` → `200`); subsequent query excluded it (`lec06_cited_when_deselected: false`); re-enabled (`is_selected: true`) and verified persistence across browser reloads (`T4`) |
| **5** | **Ask multi-document questions** | **PASS** | Multi-doc query across active `CS302` sources (`"Compare TCP Reno Fast Recovery vs TCP Tahoe on 3 duplicate ACKs and state the Mathis throughput equation."`) returned `200` nested `QueryResponse` citing both `Unit3_TCP.pdf` and `Lecture06_CongestionControl.pdf` (`3` validated citations, `0` fabricated); repeat query returned `"cached": true` and UI `Cached hit` badge (`T6`) |
| **6** | **Click inline citations `[1]` and watch PDF viewer jump to exact page** | **PASS** | `GET /api/v1/workspaces/{wid}/documents/{did}/pages/6` (`200`) and `GET .../file?access_token=...` (`200 application/pdf`); verified live Chrome click on citation `[3] Unit3/Unit4 ... p. 3` (`T5`) jumping `PdfViewerPane` to exact page with `[3] p. 3` highlight banner |
| **7** | **Highlight PDF text and trigger `Explain`** | **PASS** | Sent `selected_context` `{document_id, file_name: "Unit3_TCP.pdf", page_number: 6, excerpt, action: "Explain"}` → `200` grounded explanation citing `Unit3_TCP.pdf` p. 6; verified `SelectionQuickBar` (`Explain \| Summarise \| Key Points`) in Chrome (`T5`) |
| **8** | **Ask an out-of-scope question and verify explicit refusal** | **PASS** | Submitted `"Who won the 2023 Cricket World Cup?"` → `200` with `insufficient_evidence: true`, `citations: []`, canonical refusal message, and yellow `INSUFFICIENT_EVIDENCE` card in Chrome (`T6`) |
| **9** | **Delete a document and verify its facts vanish** | **PASS** | Before delete: query `"What is Carson's Rule FM bandwidth equation and AM transmission efficiency formula?"` cited `ECE401_Communication_Microprocessors.pdf` (`2` Chroma vectors present). Deleted doc (`DELETE 204`) → Chroma vector count `= 0`. Re-asked same question → `post_delete_insufficient_evidence: true`, `citations_after_delete: []` |

---

## Overall Verdict

**W6-Exit MVP Demo Checkpoint: `9 / 9` PASS.**  
Disposable W6 demo workspaces/user removed after verification; student workspace state (`General Coursework`, `4` Featured, `8` Recent, seeded demo PDFs & conversations) left intact.
