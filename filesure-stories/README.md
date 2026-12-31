# FileSure Stories

Independent take-home prototype for FileSure. A clean financial dashboard inspired by modern corporate-intelligence and financial SaaS products, with an original interface (not an exact copy of any proprietary product).

## Quick start in VS Code

1. Extract the ZIP. Open the **filesure-stories** folder in VS Code (the folder containing package.json).
2. Install Node.js 20.12+ or newer LTS if not already installed. Check `node -v`.
3. Open **Terminal → New Terminal** and run:

   ```sh
   npm run dev
   ```

4. Open **http://localhost:5173** in your browser. Stop the server with Ctrl+C.

No npm dependencies, Python, database, accounts, AI keys or internet access are needed for the core website. There is no need to run npm install for this version.

## What's included

- **Overview:** company summary, real dataset-driven KPIs, selectable revenue/profit chart, highlighted findings, filing distribution and correction breakdown.
- **Financial analytics:** annual reported values standardized to INR, explicit missing-year and anomalous-value indicators, source IDs.
- **Company story:** reverse-chronological events and source-linked records, with event filters.
- **Data quality:** status filters, issue details, correction/revision audit, exportable analysis and cleaned data.
- **Filing explorer:** searchable records; original versus processed JSON.
- **Hybrid dataset input:** assignment dataset loaded on entry; choose or drop another compatible JSON; reset to the assignment dataset.
- **Copilot:** default local evidence-based question retrieval (no AI key required); optional server-side LLM generation if you explicitly enable it. Source IDs open record details.

## Architecture

```
Default JSON / uploaded JSON
          |
   engine.js (browser)
   validate, normalize, deduplicate,
   select explicit revisions, flag anomalies
          |
   derived metrics + issues + timeline
          |
   dashboard / local retrieval assistant
          |
  Optional /api/chat (server-side Groq)
```

This is a deterministic rule-based data analysis engine, not a trained ML model. The local assistant is structured retrieval with answer templates, not a general-purpose LLM. The optional endpoint can use a configured LLM to phrase answers using retrieved evidence; it is not required for the project to run.

## Actual assignment results

The provided source explicitly states that the company and every figure are fictional. It contains 19 raw filing rows for Tarangini Packaging Private Limited.

| Finding | Result |
| --- | --- |
| S1081 duplicate | Normalize DD/MM/YYYY to ISO, then remove same-ID duplicate with identical values |
| Currency units | Exact conversion of declared rupees / lakhs / crores into INR, alongside original values |
| S1166 vs S1171 | Later explicitly marked revision S1171 used in the FY 2021-22 financial chart; both original records retained |
| FY 2020-21 | No accounts in the supplied dataset; leave gap, do not impute |
| S1239 | 2023-24 revenue of 8.91 lakhs is very low relative to both neighbors; possible unit inconsistency, not evidence of a confirmed correction |
| S1190 / S1102 | Matching lender and amount but repayment predates registration; keep both and avoid claiming an outstanding balance |

The engine identifies 3 corrected findings, 8 currency normalization findings and 3 unresolved findings, with 18 records remaining after exact deduplication. The latest reported FY 2024-25 revenue is ₹11.246 crore and profit is ₹1.023 crore. The dashboard rounds display values; source JSON and normalized INR amounts are available.

Counts represent findings, not unique affected rows. Missing accounts do **not** prove non-compliance, and reported revenue is **not** an estimate of business health. The source is not modified. Missing field values are flagged unknown if evidence cannot recover them.

## Upload format

Upload a JSON object with a company name and a filings array (a bare array of compatible filing records also works).

```json
{
  "company": "Example Company",
  "filings": [
    {
      "id": "F001",
      "form": "Accounts",
      "filed": "2025-10-30",
      "financial_year": "2024-25",
      "unit": "lakhs",
      "revenue": 25.5,
      "profit": 2.4
    }
  ]
}
```

Known forms are Incorporation, Accounts, Annual return, Share allotment, Loan registered, Loan repaid, Director left and Director joined. Unknown types and invalid fields are flagged. Dates accept ISO YYYY-MM-DD and Indian DD/MM/YYYY. Financial years must be YYYY-YY with consecutive years. The app supports compatible filing datasets, not arbitrary JSON business domains. Upload limit is 5 MB / 20,000 rows. Uploaded data is held in browser memory and disappears on refresh. The latest sample source is bundled as static JSON because the assignment explicitly labels it fictional; verify submission/publication permission before making a repository or deployment public.

## Optional AI backend (Groq)

Without any key, ask about loan events, directors, filing gaps, corrections, profit or revenue and Copilot will retrieve local evidence.

For optional generative responses:

1. Copy .env.example to .env.
2. Set GROQ_API_KEY to your own key and GROQ_MODEL to an available chat model identifier in your Groq account. Do not commit the .env file.
3. Restart `npm run dev`.
4. Open Copilot and explicitly enable **Use AI generation**. This sends relevant retrieved filing data to the server endpoint and then Groq. Only enable for data you have permission to send.

API endpoint: POST /api/chat with question and evidence strings. If credentials or the model are unavailable, the client falls back to the local evidence answer. The endpoint intentionally contains no persistent storage. The optional integration is not live-tested with a real key. An internet connection to Groq is needed. Before enabling a public AI endpoint in a production deployment, add authentication, rate limiting and spending limits. For the assignment, the local assistant is the safe default.

## Deploy on Vercel

1. Create a GitHub repository and push the extracted project contents. Do not commit any private keys or private data.
2. In Vercel, create a new project and import the repository.
3. Select **Other** as the framework if prompted. Use build command `npm run build` and output directory `dist`. The included vercel.json config sets these.
4. Deploy. The dashboard is statically served; no long-running backend must wake up.
5. If optional AI is appropriate, add GROQ_API_KEY and GROQ_MODEL as server-side project environment variables and redeploy. The root api/chat.js supplies the optional serverless endpoint.

Vercel deployment configuration is supplied, but this ZIP has not been deployed. No database or Render service is required.

## Project structure

```text
filesure-stories/
  public/
    index.html
    styles.css
    data/filings.json
    js/
      engine.js          # pure analytical and retrieval functions
      app.js             # UI, charts, navigation, upload, export, chat
  api/chat.js            # optional Vercel function, also used locally
  tests/
    engine.test.mjs
    ui-render.test.mjs
  server.mjs             # simple dependency-free local server
  build.mjs              # copy static site to dist
  vercel.json
  package.json
  .env.example
  .gitignore
  README.md
```

## Verification

Run `npm test` (8 automated tests) and `npm run build`. Local server smoke checks cover the main HTML, CSS, JS, JSON and unconfigured AI endpoint. Automated data tests verify deduplication, exact units, revisions, unresolved gaps, chronology, upload-compatible input and local chat retrieval. A minimal DOM stub verifies initial dashboard rendering; a full browser screenshot/interaction test was unavailable in the creation environment.

Manual verification in VS Code:
- Open dashboard and check the Tarangini company header and 19 source filings.
- Click Revenue / Profit, click a bar and inspect the source.
- In Data quality, filter Unresolved and inspect the three issues.
- Open Filing explorer and search S1171.
- Open Copilot and ask "What happened to the loan?" and "Which years have missing records?"
- Upload a test compatible JSON, check that metrics change, and reset to the original dataset.
- Export analysis, correction log, cleaned JSON and raw source.
- Resize to a narrow viewport and check the responsive navigation.

## Limitations

The analysis rules target the supplied filing schema and a small demonstration dataset; they are not comprehensive MCA compliance rules. They do not reconstruct official data or verify the company against external sources. There is no authentication, persistent upload history or production-grade AI security/rate limiting. The frontend uses original HTML/CSS/ES modules rather than React, deliberately to make it easy to run and customize with no installation overhead.
