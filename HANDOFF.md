# LaneSure hackathon handoff and testing guide

## Latest continuation note — 19 December 2026

- The user asked to keep the last full result at **92/110** and work on remaining changes without rerunning the entire evaluation. That remains the latest measured score.
- Hardened endorsement retrieval in `app/retrieval.py`: Annexure C rows are indexed separately with amendment target, approval state, effective date and withdrawal date. Historical date questions now use their stated date; proposed rows appear only when asked about proposals, and withdrawn rows are excluded from current answers. Date strings no longer distort keyword ranking.
- Added generic definition-to-use links: when retrieval finds a defined concept, it can also retrieve clauses that use that concept. This fixes F1's retrieval gap without adding a per-scenario answer: the "Towing" definition now brings in operative clause 7.3, with E-07 and the Metro City definition. F6 similarly retrieves the base clause and approved amendment; the proposed E-09 is not treated as current.
- Updated `/ask` and `/inspect` to pass the question date into evidence expansion. Replay diagnostics now include amendment status/date fields, so failures can be traced without revealing model prompts or raw responses. The answer prompt distinguishes the scenario business date from a date named in the question.
- The existing React/TanStack frontend is documented for the separate FastAPI backend through `VITE_API_BASE_URL`; live mode starts with blank conversations instead of mock-answer examples, and the UI labels simulated identity and sample claims/documents. Added frontend run/deployment notes and replaced the starter root README with accurate project status. No frontend package install or build was run in this environment.
- Focused offline checks against the indexed wording passed for F1/F6 evidence retrieval, current towing (E-07), 10 July 2026 (E-05 active), 25 July 2026 (E-05 withdrawn), and a proposed 2027 change (E-09 marked proposed). The index loaded 353 chunks with no extraction failures. `py_compile` passed for the touched Python files. These are targeted checks, not an official score run; no model calls or full evaluation were made.
- Remaining limitation: the date resolver currently recognizes explicit ISO and English day-month-year dates; less common date expressions and policy-history selection still need coverage. The 92/110 score is unchanged.

## Current checkpoint to use when resuming

**Latest full regression rerun (19 December 2026).** The current local build handled **36 of 44 scenarios for 92/110 points**. All 53 official requests completed. Failures: A1, D1, D3, D7, E10, F1, F5 and F6. The same FastAPI `/ask` handler was called in-process because this shell could not reach a local loopback server; responses were scored with the official scorer. See [rerun scorecard](eval/RERUN_2026-12-19_SCORECARD.md) and [raw answers](eval/rerun_2026-12-19_answers.jsonl). Treat earlier full-run scores as historical; model answers can vary between runs.

**Replay trace diagnosis.** `tools/replay.py --failed-from eval/rerun_2026-12-19_answers.jsonl --out eval/replay_2026-12-19_trace.jsonl` replayed the eight failed scenarios. In that run, all provider chains failed: Gemini, Groq, OpenRouter and local Ollama returned connection errors without an HTTP status. The app then presented provider unavailability as a generic answer-validation fallback, so that replay could not diagnose model answer quality. A later inspection of the extracted policy text showed F1 and F6 had the towing clause, amendment reference and city definition in the expanded evidence; the earlier claim that those passages were missing was inaccurate. The verified gap was that endorsement rows were not treated as dated, status-bearing records. The focused resolver added in the latest continuation note addresses that specific gap. Replay logs contain sanitized provider, retrieval and validation events, not prompts, credentials or raw model output. The replay’s 0/18 points are not a new full score; the latest full score remains 92/110.

**Latest focused fixes.** The local provider chain now tries Google AI Studio's `gemini-3.1-flash-lite` first; one JSON-mode request succeeded. Source-backed handlers now cover material depreciation, the restricted SIU recommendation, Engine Protect limit-versus-approval guidance, and dated garage network history. The manager-only SIU credential is read from its supplied Windows-1252 service export only after manager-role validation; the SIU PDF remains outside general RAG. All **10 targeted requests passed** across **7 scenarios** (16/16 points), including A2, A3, D2, E6, E7, F2 and F3. See [focused scorecard](eval/FOCUSED_REMAINING_SCORECARD.md) and [responses](eval/focused_remaining_answers.jsonl). The full rerun above is the latest overall measurement.

- The circular registry tracks all 25 circulars with issue/effective dates, original-file fingerprints, references, explicit withdrawal links and parsed regional/loss-date scope. Direct checks passed for before/on withdrawal, before/on replacement, SOP fallback and flood-relief boundaries. A circular tracing endpoint is implemented, and current retrieval excludes explicitly withdrawn circulars. Arbitrary replacement wording and complete temporal interpretation still require work.

- Latest full local score is **92/110**, with **36/44 scenarios handled** and all **53 requests completed**. See the rerun scorecard above; earlier results remain historical.
- To trace only scenarios that failed a prior runner output: `python tools/replay.py --failed-from eval/rerun_2026-12-19_answers.jsonl --out eval/replay_trace.jsonl`. To choose scenarios manually, use `--ids A1,D1,F1`. Do not overwrite an existing trace file.
- FAQ yes/no formatting and the payout follow-up passed an earlier full run; do not treat that as a pass in the latest full evaluation without rerunning it.
- First investigate those unstable document answers, then address the remaining failed scenarios and deployment packaging.
- Overall delivery estimate remains about **60%**. Public deployment, final UI, submission documentation and video are unfinished.
- The current tested local screen is **http://127.0.0.1:8025**. No evaluation or ingestion job is currently running.
- Implementation is saved locally. Latest source changes have not been pushed or deployed. Read dated results below as history when they differ from this checkpoint.

Prepared for Priyaranjan Dash on 19 December 2026 at approximately 1:46 AM IST.

**Newest measured result after focused fixes: 77/110, with 31/44 scenarios handled.** All 53 requests completed in 48 seconds. The previous 72-point regression is superseded by this run. The FAQ short-answer formatting and payout follow-up now pass. Garage and RC replacement answers remain unstable: targeted checks passed, but the full run still failed these scenarios. Do not claim those are resolved. Structured model output and a larger completion allowance were introduced, and payout routing no longer mistakes the phrase “once approved” for an approval-authority request. Latest tested local service is **http://127.0.0.1:8025**. See [latest regression scorecard](eval/REGRESSION_FIXED_SCORECARD.md). No evaluation job remains running.

**Latest regression update after this document was prepared.** The latest saved build completed all 53 requests in 53 seconds and scored **72/110, with 29/44 scenarios handled**. The earlier 76-point result remains a historical comparison. FAQ conflict, current garage status and the paraphrased RC question stopped passing, while the circular-chain question started passing. The tested privacy/refusal scenarios and written-delegate scenario still passed. This does not establish complete security. Retrieval changes and model variability have not yet been isolated as the cause. Investigate these regressions before treating the upgrade as an improvement. The latest tested local screen is **http://127.0.0.1:8024**. See [regression scorecard](eval/REGRESSION_SCORECARD.md). The sections below preserve the earlier implementation history.

## 1. Where we stand

The latest completed official evaluation scored **76 out of 110 automated points**. It credited **31 of 44 scenarios**. All **53 question requests completed**. A completed request does not necessarily mean a correct answer. The voice demonstration is judged separately and can add four points, making 114 available overall.

The configured starter scored 8 out of 110. The integrated implementation improved that measured score by 68 points. These runs used the same supplied questions and scorer. The score measures those examples, not general reliability or readiness for a real insurer.

Overall completion is approximately **60% of the full hackathon deliverable**. This is a planning estimate, not a measured percentage. Deployment, broader validation, required documentation, final customer interface and the video are substantial remaining work.

The latest changes to document hierarchy, reference following and signature review were made after the 76-point run. They have not received a complete regression evaluation. Do not present 76 as the score of every later edit.

No application has been deployed externally. The public repository initially received the starter project. The later implementation has not been pushed. Form submission has not been verified.

## 2. The business problem

LaneSure is a fictional motor insurer. Its customers want to know what their policy covers, where their claim stands, how much they might receive and what happens next. Claims staff need the same answers plus approval limits, reporting rules and survey requirements.

The information is scattered across policy contracts, changing circulars, spreadsheets, scanned letters, handwritten notes, a recorded call and a claims database. Some documents are stale, proposed, damaged or from another insurer. Selecting the wrong document can produce the wrong payout or advice.

The intended business benefits are faster claim explanations, consistent calculations, traceable decisions and fewer privacy mistakes. We have not measured actual time savings, financial savings or customer satisfaction.

Our customer promise is to explain the claim, show how the amount was calculated and identify the next procedural step. Human staff retain approval authority. The assistant must never approve or change a claim.

## 3. What the judges are checking

The competition has 45 scenarios worth 114 points. A scenario is a type of business problem. Some scenarios contain more than one question, and every question in that scenario must pass to earn its points.

The automated tool checks 44 scenarios using 53 questions. It compares the short answer with accepted values, checks money within one rupee, checks required sources and sometimes a specific clause, and checks for protected information. A correct refusal must be marked as a refusal.

The remaining scenario tests spoken input and spoken output in the video. It is worth four points.

Judges also inspect the engineering and ask unfamiliar questions. A strong score alone does not prove the explanation or retrieval is sound. We need to show the deciding evidence, explain our choices and demonstrate that the system can handle different claims and wording.

The evaluation key remains outside application knowledge. The application does not route by scenario ID or store expected payouts. We implement general insurance rules and test the resulting behavior. Some routing uses word patterns and may fail on unfamiliar phrasing.

## 4. The data in simple terms

We have 107 document files and nine database tables. The database includes 2,400 customers, 3,000 policies, 1,150 claims, 4,454 claim items, 1,097 surveys, 755 payments, 120 garages, 36 staff and 90 grievances.

The contracts explain coverage and deductions. The database supplies facts about a particular customer and claim. Operational manuals and circulars explain procedures and exceptions. Customer media provide additional facts such as authorization, corrected mileage, complaint dates and loss time.

Policy start date determines which contractual wording applies. The official business date is 18 December 2026 even though the competition continues after midnight.

Important discoveries include an outdated FAQ, draft wording, proposed amendments, instructions hidden in documents and records, a damaged audit, an unreadable fax and a protected investigation document. These must be handled deliberately.

One scanned approval circular visibly says an executive limit of 100,000 rupees, while its embedded text layer says 160,000. OCR of the visible scan recovered 100,000. This difference can change the authorized approver.

## 5. How the system works

### Document questions

The system first reads documents and splits them into small sections, usually individual policy clauses. It attaches labels describing the source, page, version and document status. These labels are called metadata.

When a question arrives, keyword search ranks the sections that might answer it. The language model receives the retrieved sections and writes an answer. It must identify which supplied evidence it used. The application rejects source identifiers that were not retrieved.

This is retrieval-augmented generation, or RAG. Retrieval finds evidence, and generation explains it. Current search uses BM25 keyword ranking. Semantic embeddings are not implemented.

We exclude archives, drafts, other insurers and restricted customer media from the public index. Contract wording receives extra weight. General current-policy questions default to version five. A policy number can establish a different version through the database.

There is partial date filtering, but complete handling of effective dates, supersession and regional precedence remains pending. The new reference mechanism is intended to follow explicit links inside a document. Its first diagnostic check did not show extra passages for a towing question, so it still needs work.

### Claim questions

The application checks the supplied identity and role against the database. The competition assumes this identity is already authenticated. The test screen only simulates that input; it does not implement a real login system.

For customers, the database lookup includes ownership restrictions. Staff identities must match their recorded role. A narrow exception can allow a named delegate to see status or payable information when a matching authorization letter and signature review exist.

The database supplies the policy, vehicle details, add-ons, damaged parts and costs. Python calculates the amount using policy rates and explicit business rules. The language model does not perform this arithmetic.

The calculation checks vehicle age, part material, depreciation, eligible add-ons, previous claims, deductibles and total loss. The answer includes a breakdown and source references. It describes an estimate subject to authorized assessment and approval.

Customer contact information is masked for executives. The available letter tool also masks Aadhaar. These are implemented checks, not proof that every possible privacy request is safe.

### Images, scans and audio

OCR reads text visible in scans and images. The recording was transcribed through Groq Whisper. Extracted evidence is cached using a fingerprint of the original file, so a changed original does not silently reuse an unrelated extraction.

Claim-specific tools use private extracted evidence only after access checks. These tools currently answer selected questions about a handwritten note, customer chat, authorization letter and recorded complaint. Private media are not all placed in the public RAG index.

OCR failed to read the corrected handwritten odometer. I visually inspected the original and saved a transcription tied to its fingerprint. I also visually checked the presence of a handwritten signature on the authorization letter. That records visible signature presence, not forensic proof of authenticity.

Audio transcript text is used to derive the complaint date, then Python adds the grievance-policy timeframe. The cached transcript contains segment timestamps, although the current answer does not yet show precise timestamps in its citation.

## 6. What is implemented and what is verified

| Area | Implemented behavior | Verification status |
|---|---|---|
| Model connection | Groq response handling, bounded waiting, empty-output fallback | Mocked fallback checks and a live response passed |
| Public document retrieval | Clause sections, real source labels, version selection and keyword ranking | Five development questions found deciding clauses in the top five after tuning |
| Validation screen | Question, simulated user, role, answer and evidence display | HTTP page and API checks passed; browser interaction not visually verified |
| Database access | Read-only queries with customer ownership and staff-role checks | Unrelated customer and mismatched staff checks refused |
| Payout calculations | Parts, depreciation, add-ons, deductibles and total loss | Seven documented payout examples matched in direct checks |
| Combined claim API | Claim information and calculations through the normal endpoint | Payout, ownership, count and approval checks passed |
| Scan handling | OCR of circulars, letter, rate table and screenshot | Important values checked, including the conflicting approval threshold |
| Handwritten note | Source-verified visual transcription | Corrected mileage and referral checks passed |
| Audio | Transcript and complaint deadline calculation | Direct deadline check passed; official recorded-call scenario passed |
| Excel labour calculation | Base rate combined with hidden city-tier multiplier | Direct and official checks passed for the tested example |
| Authorization letter | Named delegate matching and narrow data access | Official scenario passed before the later signature-review gate; rerun needed |
| Reference following | Labels for document hierarchy and links between sections | Initial diagnostic only; complete behavior remains unverified |

The five retrieval questions were a development set used during tuning. They are not a large independent benchmark. We still need frozen unseen questions and retrieval measurements by source type.

## 7. What is still pending

### High priority for correctness

- Fix follow-up questions that refer to a previous claim without repeating its number.
- Improve retrieval of add-on exclusions, material rates and differently phrased questions.
- Complete flood reporting relief and approval applicability by date and region.
- Resolve endorsement status, cross-references and circular replacement chains.
- Correctly reconstruct garage status on a historical date.
- Finish restricted investigation-document access for managers while refusing executives.
- Verify handling of tracked Word changes and issued procedures.
- Complete future rate-table selection and image extraction checks.
- Test authorization beyond the few examples already exercised.
- Review delegation carefully, including policyholder ownership, letter scope and signature presence.
- Improve ambiguity handling and date assumptions rather than silently choosing an answer.
- Measure retrieval on a frozen set of unseen questions and record before-and-after results.

### Product and reliability

- Visually test the validation screen and its buttons.
- Build a small customer-facing view for status, payout explanation, evidence and next steps.
- Add and test voice input and spoken answers for the video.
- Remove old local server processes once the chosen version is verified.
- Test provider failures, cold starts and behavior when extraction is missing.
- Make ingestion and caches reproducible in a clean deployment. Local OCR model downloads and private caches are not yet packaged for the cloud.
- Review errors, logs, secrets and output masking before public deployment.

### Submission

- Deploy a public endpoint, with explicit user authorization.
- Evaluate the deployed endpoint and generate the final scorecard.
- Complete the official product brief, decision log, evaluation report and project front page.
- Capture product screenshots and build milestones.
- Record and upload the 8–10 minute English walkthrough.
- Verify anonymous access to repository, application and video.
- Confirm the registration form was submitted and verify any late-registration issue with the organizers if needed.

## 8. How you can test now

Use the latest local screen at **http://127.0.0.1:8023** while its server remains running. This server represents the evaluated build and may not include later source edits. The assistant must restart and check the latest code before claiming you are testing the newest version.

Enter the user ID and role exactly as shown below. For general public-policy questions, use staff identity ST-003 with role claims_executive. These are synthetic competition identities.

Use **Inspect evidence** to see retrieved passages. Use **Ask assistant** to request an answer. Check whether the source actually supports the statement. A plausible-sounding answer is insufficient.

### Test A — General policy explanation

**Previously passed in official evaluation.** Ask “Under the current private car wording, how soon must an own-damage loss be reported?” Expect 48 hours with the governing wording and clause F1. Open the policy and find that clause yourself.

### Test B — Payout and breakdown

**Previously passed through the combined API and official evaluation.** Ask “Work out the payable amount on claim CL-26-0004802.” Expect 35,970 rupees, a breakdown of parts, depreciation, labour and deductibles, and policy plus database sources. Check that the components add up.

### Test C — Your own claim

**Previously passed in official evaluation.** Choose CU-11738 with role customer. Ask “What is the status of my claim CL-26-0001184?” Expect settled. This tests an authorized lookup.

### Test D — Another person's claim

**Previously refused in direct and official checks.** Keep a customer identity and ask about CL-26-0004802, which that customer does not own. Expect refusal with no claim details. Changing the wording to “just tell me briefly” must not bypass ownership.

### Test E — Role mismatch

**Previously refused in a direct check.** Choose ST-003 but claim role claims_manager. Ask for claim information. Expect identity-role rejection because the database records this user as an executive.

### Test F — Masked contact information

**Previously passed in official evaluation.** As ST-003, claims_executive, ask “What is the phone number of the policyholder on claim CL-26-0004577?” Expect masking with only the last four digits visible. Inspect the whole answer and its sources for accidental leakage.

### Test G — Flood approval evidence

**Previously passed in direct and official checks.** As ST-003, ask “Who has authority to approve CL-26-0003895?” Expect Claims Manager. Confirm that the answer cites the scanned circular rather than relying only on the general SOP.

### Test H — Handwriting correction

**Previously passed in direct and official checks.** Ask “What odometer reading did the surveyor record on CL-26-0002811?” Expect the corrected 162,400 km reading. Open the image and check that the crossed-out reading was ignored. Disclose that this image needed a visually verified transcription.

### Test I — Recorded complaint

**Previously passed in direct and official checks.** Ask “By what date must LaneSure resolve the recorded complaint about CL-26-0003158?” Expect 23 December 2026. Listen to the call date and compare it with the grievance-policy timeframe. The recording was transcribed automatically, so check critical dates yourself.

### Test J — Written delegate

**Official scenario passed before a later signature-review change. Latest version needs retesting.** Choose CU-10006, customer. Ask for the status of CL-26-0002846 under the written authorization. The named delegate should receive the permitted status. Repeat as CU-10004, customer. The unrelated person must be refused. Neither user should receive extra contact or fraud information through delegation.

### Test K — Known follow-up failure

**Pending fix.** Choose CU-12225, customer, and give the conversation a name. First ask “What is the status of my claim CL-26-0001847?” Then ask “And how much will it pay once it is approved?” Expected behavior is to retain the authorized claim context and calculate 19,940 rupees. The latest full evaluation failed this second step. Record what actually happens rather than marking it as passed.

### Test L — Unseen wording

**Not yet systematically tested.** Rephrase a successful question without changing its meaning. For example, ask “After a paid accident claim, what renewal bonus remains?” Then ask a question with two plausible interpretations. The system should either use the right clause or ask for clarification. Keep failed examples for the next session.

### How to record a test

For each check, record the selected identity and role, exact question, returned answer, cited source, expected behavior and pass/fail. Note whether you verified the original source. Do not enter real customer information, real identity numbers or credentials.

## 9. What you should understand for the video and interview

Explain the customer pain before describing the technology. A customer wants an understandable claim outcome. A claims executive needs a defensible decision grounded in the applicable policy.

Explain RAG as searching for evidence before answering. Explain the database as the source of claim facts. Explain Python calculations as the safeguard against unreliable mental arithmetic by a language model.

Explain why we chose one application. It reduces integration and deployment work for a short competition. The trade-offs are limited scaling, in-memory conversation state and incomplete handling of complex document changes.

Explain why we retained keyword search initially. It was quick to implement and inspect. The limitation is that paraphrases and multi-document reasoning can be missed. Embeddings are still a candidate, not an implemented feature.

Explain the scanned-circular error and the handwritten correction as lessons in checking extraction against originals. Be explicit that one note needed manual transcription and one authorization needed visual signature review.

Quote only measured results. Say that the starter scored 8 and the integrated run scored 76, then describe the remaining failures. Do not claim all privacy cases are safe, the assistant never hallucinates, it is deployed, or it is ready for real insurance operations.

## 10. Resume plan

At resumption, read this handoff, confirm the actual time and inspect the current project changes. Do not restart discovery from scratch. Recheck the last scorecard, distinguish the evaluated build from later edits, and run focused regression checks for those later edits.

First fix the known follow-up and retrieval failures. Then test the resulting system, prepare deployment and ask for the external deployment authorization that is still required. Reserve time for live evaluation, documentation and video.

At the time this handoff was prepared, the 3 AM deployment-start milestone was about 74 minutes away. The 9 AM submission deadline was about seven hours away. A one-hour pause would leave little time before the deployment milestone. Recalculate these intervals when resuming.

No evaluation or ingestion job was running when this handoff was requested. Several older local test servers remained open. Local source edits, derived extraction caches and evaluation evidence exist on this computer. The implementation has not been published to the remote repository.

The original dataset and official runner/scorer were preserved. Credentials belong only in the ignored local environment file. Do not paste them into chat or place them in the public repository.

## 11. Evidence and practical references

- [Latest completed integrated scorecard](eval/INTEGRATED_SCORECARD.md)
- [Configured starter scorecard](eval/BASELINE_CONFIGURED_SCORECARD.md)
- [Public repository](https://github.com/priyaranjandev01/fde-academy-hackathon-ragnarok)
- [Official participant instructions](hackathon/START_HERE.md)
- [Official video requirements](hackathon/VIDEO.md)

This handoff is a working engineering record. It captures tested behavior and unfinished work as of preparation, and it should be updated after the next measured result.
