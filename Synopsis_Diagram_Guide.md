# BidCompAI — Synopsis Diagram Guide & Viva Reference

**Project:** AI-Powered Integrated Bid Compliance Verification Platform for GeM Procurement (`BidCompAI`)  
**Scope Note:** All diagrams in `Synopsis_Diagrams/` are derived directly from the implemented source code (`index.html`–`report.html`, `js/*.js`, `server/index.js`, `server/routes/*.js`, `server/controllers/*.js`, `server/middleware/*.js`, `server/services/geminiService.js`, `server/models/*.js`). Unimplemented features (OCR, live government portal APIs, hash-chain audit ledgers) are strictly excluded.

---

## 1. Layered System Architecture Diagram
- **Files:** `Synopsis_Diagrams/01_System_Architecture/` (`System_Architecture.png`, `System_Architecture.svg`, `System_Architecture.mmd`)
- **Purpose:** Illustrates the 5-tier full-stack architecture separating client presentation, Express REST routing & controllers, security/guardrail enforcement, PDF/Gemini AI processing, and dual persistence (MongoDB Atlas + local `server/uploads/`).
- **Explanation of Components:**
  - **Layer 1 – Presentation Layer:** 11 HTML5/CSS3/Vanilla JS pages (`index.html`, `login.html`, `register.html`, `bidder-dashboard.html`, `bidder-profile.html`, `bidder-vault.html`, `bidder-audit-new.html`, `bidder-audit-result.html`, `buyer-dashboard.html`, `buyer-evaluate.html`, `report.html`) powered by `api.js` (`credentials: 'include'`), `layout.js`, `state.js`, and page controllers.
  - **Layer 2 – Application / Backend Layer:** Node.js + Express.js (`server/index.js`, port `5000`), mounting `/api/auth`, `/api/bidder`, `/api/audits`, and `/api/buyer/evaluations` ahead of `express.static('..')`. Includes `authController`, `bidderController`, `auditController`, `demoAuditController`, `buyerController`, and RBAC middleware (`protect`, `requireRole`).
  - **Layer 3 – Security Layer:** `bcryptjs` password hashing (salt = 10), `jsonwebtoken` (7-day expiry), HTTP-Only cookie `bidcomp_token` (with `Bearer` fallback), route-level RBAC guards, and `upload.js` PDF guardrails (`.pdf`/MIME, ≤ 10 MB, `%PDF-` magic bytes, no `/Encrypt`).
  - **Layer 4 – Document Processing & AI Layer:** `multer` disk upload -> `validatePdfIntegrity()` -> `pdf-parse` raw text extraction -> `geminiService.js` (`gemini-1.5-flash` via `@google/generative-ai`) with `evaluateDeterministic()` fallback -> 0–100 readiness score & 10-clause report generation.
  - **Layer 5 – Data Storage Layer:** MongoDB Atlas (`config/db.js` forcing DNS `8.8.8.8`/`1.1.1.1` and IPv4) via Mongoose ODM v8.5 (`User`, `CompanyProfile`, `VaultDoc`, `AuditReport`, `BuyerEvaluation`), plus separate local disk storage (`server/uploads/`, served at `/uploads`).
- **Recommended Synopsis Section:** *Section 4 / 5 — System Architecture & Proposed Methodology*
- **Figure Caption:** *Figure 1: Layered System Architecture of BidCompAI showing Presentation, Application, Security, AI/Document Processing, and Data Storage Layers.*
- **Short Viva Explanation:** "BidCompAI follows a 5-layer architecture. The Vanilla JS frontend communicates with an Express.js REST backend using HTTP-Only JWT cookies (`bidcomp_token`). Uploaded PDFs pass deterministic Multer and magic-byte/encryption guardrails before `pdf-parse` extracts raw text, which `geminiService.js` evaluates via Google Gemini (`gemini-1.5-flash`) with a deterministic rule-based fallback. Structured metadata and audit reports are stored in MongoDB Atlas while PDF binaries reside in `server/uploads/`."

---

## 2. Data Flow Diagrams (DFD Level 0 & Level 1)

### 2A. DFD Level 0 – Context Diagram
- **Files:** `Synopsis_Diagrams/02_DFD/` (`DFD_Level_0_Context.png`, `DFD_Level_0_Context.svg`, `DFD_Level_0_Context.mmd`)
- **Purpose:** Defines the overall system boundary (`Process 0: BidCompAI`) and all data exchanged with its three external entities: `Bidder`, `Government Buyer`, and `Google Gemini AI API`.
- **Explanation of Components:**
  - **Bidder -> System:** Registration/login credentials, Company KYC (PAN, GSTIN, Udyam, IFSC, turnover), statutory Vault PDFs, and GeM tender PDFs/presets.
  - **System -> Bidder:** Readiness score (0–100), compliance gaps, audit report, re-verification results, and auto-drafted declarations.
  - **System <-> Gemini AI API:** Sends extracted tender text excerpt + KYC/vault summary; receives structured 10-clause JSON evaluation.
  - **Government Buyer <-> System:** Submits buyer login and multi-bidder evaluation requests; receives comparison matrices, qualification status, and printable certificates/CSV.
- **Recommended Synopsis Section:** *Section 4 / 9 — System Analysis & Data Flow*
- **Figure Caption:** *Figure 2: Context-Level Data Flow Diagram (DFD Level 0) of BidCompAI.*
- **Short Viva Explanation:** "The Context Diagram treats BidCompAI as Process 0 interacting with three external entities: Bidders submit KYC and tender/vault PDFs to receive readiness scores and reports; the Gemini API receives extracted text and returns structured clause JSON; Government Buyers submit evaluation parameters and receive multi-bidder comparison matrices."

### 2B. DFD Level 1
- **Files:** `Synopsis_Diagrams/02_DFD/` (`DFD_Level_1.png`, `DFD_Level_1.svg`, `DFD_Level_1.mmd`)
- **Purpose:** Decomposes Process 0 into seven functional processes (`P1`–`P7`) and six persistent data stores (`D1`–`D6`), balanced 1:1 with Level 0.
- **Explanation of Components:**
  - **Processes:** `P1` User Auth & Role Mgmt (`authController`), `P2` Bidder Profile & KYC Mgmt (`bidderController`), `P3` Document Upload & Validation (`upload.js` + `VaultDoc`), `P4` PDF Extraction & Clause Analysis (`pdf-parse` + `geminiService`), `P5` Compliance Verification & Scoring, `P6` Audit Report & Re-Verification (`auditController`), `P7` Buyer Evaluation & Matrix (`buyerController`).
  - **Data Stores:** `D1: User`, `D2: CompanyProfile`, `D3: VaultDoc`, `D4: AuditReport`, `D5: BuyerEvaluation`, `D6: PDF Storage (server/uploads/)`.
- **Recommended Synopsis Section:** *Section 9 — Proposed Methodology / Detailed Data Flow*
- **Figure Caption:** *Figure 3: Level 1 Data Flow Diagram illustrating Processes P1–P7 and Data Stores D1–D6.*
- **Short Viva Explanation:** "Level 1 balances the Context Diagram across seven processes: P1 handles JWT authentication (`D1`), P2 manages KYC guardrails (`D2`), P3 validates PDFs and stores binaries in `D6` and metadata in `D3`, P4 extracts tender clauses with `pdf-parse` and Gemini, P5 scores compliance against `D2`/`D3`, P6 manages audit reports and v1-to-v2 re-verification (`D4`), and P7 powers buyer screening matrices (`D5`)."

---

## 3. Database ER Diagram / MongoDB Logical Data Model
- **Files:** `Synopsis_Diagrams/03_Database_ER/` (`Database_ER_Diagram.png`, `Database_ER_Diagram.svg`, `Database_ER_Diagram.mmd`, `Database_Data_Dictionary.md`)
- **Purpose:** Documents the logical schema of all five MongoDB collections defined via Mongoose, distinguishing `ObjectId` references from embedded sub-schemas.
- **Explanation of Components:**
  - **`User` (`users`):** Central account entity (`_id`, `email` unique, `passwordHash` `select: false`, `role`, `isProfileComplete`).
  - **`CompanyProfile` (`companyprofiles`):** 1:1 with `User` (`userId` unique `ObjectId` ref); stores PAN, GSTIN, Udyam, IFSC, verification flags, FY1–FY3 turnover, and `pre('save')`-computed `avgTurnover` & `entityType`.
  - **`VaultDoc` (`vaultdocs`):** 1:N with `User`; stores PDF metadata (`fileName`, `filePath`, `fileSizeBytes`), `extractedPan`/`extractedGstin`, and `pre('save')` Expiry Gatekeeper `status`.
  - **`AuditReport` (`auditreports`):** 1:N with `User`; embeds `clauses[]` (`clauseSchema`, `_id: false`), `versions[]` (`versionSchema`, `_id: false`), and `declarations{ mii, nonBlacklisting, emd }`.
  - **`BuyerEvaluation` (`buyerevaluations`):** 1:N with buyer `User` (`buyerId`); unique compound index `{ buyerId, bidId }`; embeds `bidders[]` (`bidderRowSchema`, length 2–4).
- **Recommended Synopsis Section:** *Section 6 / 9 — Database Design*
- **Figure Caption:** *Figure 4: Logical Entity-Relationship Data Model for MongoDB Atlas Collections and Embedded Subdocuments.*
- **Short Viva Explanation:** "We use MongoDB Atlas with five Mongoose models. `User` has a 1:1 relationship with `CompanyProfile` and 1:N relationships with `VaultDoc`, `AuditReport`, and `BuyerEvaluation`. High-cohesion nested lists like `clauses[]`, `versions[]`, and `bidders[]` are embedded directly inside their parent documents with `_id: false` for atomic reads."

---

## 4. UML Use Case Diagram
- **Files:** `Synopsis_Diagrams/04_Use_Case/` (`Use_Case_Diagram.png`, `Use_Case_Diagram.svg`, `Use_Case_Diagram.puml`)
- **Purpose:** Captures all role-specific functional capabilities available to the `Bidder` and `Government Buyer` actors inside the `BidCompAI` boundary.
- **Explanation of Components:**
  - **Bidder Use Cases:** Register/Login, Manage Company Profile & Smart Block KYC, Upload & Manage Vault, Upload Tender PDF / Select Preset, Run AI Compliance Audit, View Readiness Score & Gaps, Re-verify Compliance (`«extend»`), Auto-Draft Declarations (`«extend»`), Download/Print Report.
  - **Government Buyer Use Cases:** Login (Buyer Role), Access Buyer Dashboard, Create Bidder Evaluation, Compare Bidder Matrix (`«include»`), Review Compliance Results & Report.
  - **Shared Included Use Case:** `Validate PDF (%PDF- & /Encrypt)` included by vault upload, tender upload, and audit execution.
- **Recommended Synopsis Section:** *Section 4 / 5 — Functional Requirements & Use Cases*
- **Figure Caption:** *Figure 5: UML Use Case Diagram for BidCompAI Bidder and Government Buyer Actors.*
- **Short Viva Explanation:** "The system supports two role-isolated actors. Bidders manage KYC, vault certificates, tender audits, iterative re-verification, and declaration drafting, while PDF uploads strictly `«include»` format and encryption guardrails. Government Buyers log in to screen 2–4 competing bidders side by side and review compliance reports."

---

## 5. UML Sequence Diagram (AI Compliance Audit)
- **Files:** `Synopsis_Diagrams/05_Sequence/` (`Sequence_AI_Compliance_Audit.png`, `Sequence_AI_Compliance_Audit.svg`, `Sequence_AI_Compliance_Audit.mmd`, `Sequence_AI_Compliance_Audit.puml`)
- **Purpose:** Details the chronological interaction across 8 participants during `POST /api/audits/run`.
- **Explanation of Components:** Lifelines for `Bidder`, `Frontend`, `Express.js`, `Auth Middleware`, `Upload Middleware`, `pdf-parse`, `Gemini API`, and `MongoDB Atlas`, including the `alt` fragment showing primary Gemini (`gemini-1.5-flash`) execution versus `evaluateDeterministic()` fallback.
- **Recommended Synopsis Section:** *Section 9 — Methodology / Audit Pipeline Workflow*
- **Figure Caption:** *Figure 6: UML Sequence Diagram for the End-to-End AI Compliance Audit Process.*
- **Short Viva Explanation:** "When a bidder starts an audit, the frontend posts multipart `FormData` with the `bidcomp_token` cookie. Express authenticates the bidder role, Multer saves and validates the PDF (`%PDF-`, no `/Encrypt`), `pdf-parse` extracts tender text, and MongoDB supplies the bidder's KYC and Vault records. `geminiService.js` calls Gemini 1.5 Flash—or falls back deterministically if the key is absent or rate-limited—before saving `AuditReport` v1."

---

## 6. UML Component Diagram
- **Files:** `Synopsis_Diagrams/06_Component/` (`Component_Diagram.png`, `Component_Diagram.svg`, `Component_Diagram.mmd`, `Component_Diagram.puml`)
- **Purpose:** Shows the modular code organization across Frontend Browser packages, Express Backend packages, and External/Storage systems.
- **Explanation of Components:** Groups `Auth & Landing UI`, `Bidder Portal UI`, `Buyer & Certificate UI`, and `Client API & Shell Core` against `Express Router & Entry`, `Middleware Components`, `Domain Controllers`, `AI & PDF Engine`, `Mongoose Data Models`, `Google Gemini API`, `MongoDB Atlas`, and `Local Disk (uploads/)`.
- **Recommended Synopsis Section:** *Section 6 / 8 — Software Architecture & Module Design*
- **Figure Caption:** *Figure 7: UML Component Diagram showing Frontend, Backend, and External Dependencies.*
- **Short Viva Explanation:** "The codebase is cleanly modularized: the frontend relies on `api.js` and `layout.js` to talk to Express route modules, which compose `auth.js` and `upload.js` middleware ahead of controllers, `geminiService.js`, `pdf-parse`, and five Mongoose models."

---

## 7. UML Deployment Diagram
- **Files:** `Synopsis_Diagrams/07_Deployment/` (`Deployment_Diagram.png`, `Deployment_Diagram.svg`, `Deployment_Diagram.puml`)
- **Purpose:** Depicts the actual runtime topology without assuming any unconfigured cloud PaaS/IaaS provider.
- **Explanation of Components:** `«device» Client Web Browser`, `«executionEnvironment» Node.js / Express.js Server (:5000)`, `«storage» Local Server File System (server/uploads/)`, `«cloudDatabase» MongoDB Atlas Cluster` (TLS/SRV over IPv4 with `8.8.8.8`/`1.1.1.1`), and `«externalCloudService» Google Gemini API`.
- **Recommended Synopsis Section:** *Section 7 / 8 — Hardware, Software & Deployment Architecture*
- **Figure Caption:** *Figure 8: UML Deployment Diagram of BidCompAI Runtime Environment.*
- **Short Viva Explanation:** "BidCompAI runs as a unified Node.js/Express server on port 5000 that serves both the static HTML/JS frontend and `/api/*` endpoints, persists PDFs on local disk (`server/uploads/`), connects over TLS to MongoDB Atlas (with forced IPv4 and Google/Cloudflare DNS for SRV reliability), and calls Google Gemini over HTTPS."

---

## 8. UML Activity Diagram
- **Files:** `Synopsis_Diagrams/08_Activity/` (`Activity_Diagram.png`, `Activity_Diagram.svg`, `Activity_Diagram.mmd`, `Activity_Diagram.puml`)
- **Purpose:** Models the end-to-end operational control flow across four swimlanes (`Bidder`, `Frontend & Multer Guardrails`, `Backend Engine & pdf-parse`, `Gemini AI & MongoDB Atlas`), including validation branches, vault vs. audit routing, AI fallback, and the `v1 -> v2` re-verification loop.
- **Recommended Synopsis Section:** *Section 9 — Proposed Methodology & Workflow*
- **Figure Caption:** *Figure 9: UML Activity Diagram illustrating Validation Guardrails, Compliance Scoring, and Iterative Re-Verification.*
- **Short Viva Explanation:** "The activity diagram highlights how deterministic guardrails gate every PDF upload before text extraction, how Gemini AI and deterministic fallback converge to produce a 0–100 score, and how bidders iteratively resolve failing clauses via `reverify` or auto-drafted declarations before printing the A4 certificate."

---

## 9. Authentication & RBAC Flow Diagram
- **Files:** `Synopsis_Diagrams/09_Authentication/` (`Authentication_Flow.png`, `Authentication_Flow.svg`, `Authentication_Flow.mmd`, `Authentication_Flow.puml`)
- **Purpose:** Documents credential hashing, JWT issuance, HTTP-Only cookie transport, and dual-stage middleware enforcement (`protect` + `requireRole`).
- **Explanation of Components:** Covers Phase A (`register`, `login`, `demo-login`, `logout`, `bcryptjs`, 7-day JWT, `bidcomp_token` cookie, `redirectAfterLogin`) and Phase B (`protect()` cookie/Bearer extraction, `jwt.verify()`, `-passwordHash` lookup, `requireRole('bidder'|'buyer')`, and the implemented route protection matrix).
- **Recommended Synopsis Section:** *Section 5 / 6 — Security Architecture & Access Control*
- **Figure Caption:** *Figure 10: Authentication, HTTP-Only JWT Cookie, and Role-Based Access Control (RBAC) Flow.*
- **Short Viva Explanation:** "Passwords are hashed with `bcryptjs` (salt = 10) and excluded from queries (`select: false`). On login, Express signs a 7-day JWT stored in an HTTP-Only cookie (`bidcomp_token`). Every protected endpoint runs `protect()` to verify the token and load the user, followed by `requireRole()` to isolate bidder and buyer routes."
