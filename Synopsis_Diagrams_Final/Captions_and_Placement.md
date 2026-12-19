# BidCompAI — Synopsis Diagrams (Captions & Recommended Placement)

All diagrams in `Synopsis_Diagrams_Final/` are derived from the implemented BidCompAI prototype source code, use standard academic notation (white background, navy blue & light blue palette), and clearly distinguish implemented behavior from conceptual/proposed Government Buyer workflows.

---

## 1. System Architecture Diagram
- **Files:** `01_System_Architecture/System_Architecture.png` & `.svg`
- **Figure Caption:** *Figure 1: Layered System Architecture of the BidCompAI Platform.*
- **Recommended Placement:** **Section 4 / Section 5 (Proposed System & Technical Architecture)** — immediately after introducing the technology stack (HTML5/JS, Node.js/Express, `pdf-parse`, Gemini API, MongoDB Atlas).

## 2. Data Flow Diagram (DFD Level 0 & Level 1)
- **Files:**
  - `02_DFD/DFD_Level_0.png` & `.svg`
  - `02_DFD/DFD_Level_1.png` & `.svg`
- **Figure Captions:**
  - *Figure 2: Context-Level Data Flow Diagram (DFD Level 0) of BidCompAI.*
  - *Figure 3: Level 1 Data Flow Diagram illustrating Processes (P1–P6) and Data Stores (D1–D6).*
- **Recommended Placement:** **Section 6 / System Analysis & Design (Data Flow Modeling)** — place Level 0 first to define system boundaries, followed by Level 1 to detail internal processes and MongoDB/file data stores.

## 3. Activity Diagram
- **Files:** `03_Activity_Diagram/Activity_Diagram.png` & `.svg`
- **Figure Caption:** *Figure 4: UML Activity Diagram depicting the Bidder Compliance Verification Workflow and Proposed Government Buyer Report Review.*
- **Recommended Placement:** **Section 7 / Proposed Methodology (Workflow & Execution Flow)** — illustrates step-by-step execution from login and PDF guardrails (`%PDF-`, size, encryption) through `pdf-parse`, Gemini AI / deterministic scoring, `v1 → v2` re-verification, and buyer decision support.

## 4. Use Case Diagram
- **Files:** `04_Use_Case_Diagram/Use_Case_Diagram.png` & `.svg`
- **Figure Caption:** *Figure 5: UML Use Case Diagram showing Role-Separated Capabilities for Bidder and Government Buyer Actors.*
- **Recommended Placement:** **Section 3 / Section 4 (Objectives, Scope & Functional Requirements)** — clearly separates implemented Bidder features from implemented vs. intended/proposed Government Buyer capabilities.
