# CampusDocs — Proof-of-Concept Run Guide (`docs/poc/`)

Run the Phase 1 walking skeleton (`POC-1` through `POC-4`):

```powershell
# 1. Activate backend virtual environment
cd backend
.\.venv\Scripts\activate
cd ..

# 2. Local POC-1 -> POC-3 + isolation probe (no Gemini key required)
python scripts\extract_pdf.py --skip-llm

# 3. Full POC-1 -> POC-4 including live Gemini API call (requires GEMINI_API_KEY in root .env)
python scripts\extract_pdf.py
```

Outputs generated in `docs/poc/`:
- `poc1_extracted_sample.json` — sample 1-based page extraction JSON
- `poc1_3_run_output.json` — full metrics JSON from the latest walking-skeleton execution
- `poc1-4_observations.md` — recorded metrics, chunk-size comparison, and environment notes
