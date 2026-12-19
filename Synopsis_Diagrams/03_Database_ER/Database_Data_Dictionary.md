# BidCompAI — MongoDB Data Dictionary (Mongoose ODM v8.5)

Derived directly from `server/models/*.js`. Note that MongoDB is a document-oriented NoSQL database; references use `ObjectId` pointers while nested structures (`clauses`, `versions`, `declarations`, `bidders`) are stored as **embedded subdocuments** with `_id: false`.

---

## 1. Collection: `users` (`User.js`)
Stores registered Bidders (vendors) and Government Buyers (evaluators).

| Field | Type | Constraints / Indexes | Description |
|---|---|---|---|
| `_id` | `ObjectId` | Primary Key (Auto) | Unique MongoDB document identifier |
| `name` | `String` | Required, `trim` | Full name of user (min 2 chars enforced in controller) |
| `email` | `String` | Required, `unique`, `lowercase`, regex | Login email address |
| `passwordHash` | `String` | Required, `select: false` | `bcryptjs` hash (salt rounds = 10); excluded from default queries |
| `role` | `String` | Required, Enum(`bidder`, `buyer`), default `bidder` | User role for RBAC enforcement |
| `isProfileComplete` | `Boolean` | Default `false` | Tracks whether bidder completed Company KYC onboarding |
| `createdAt` / `updatedAt` | `Date` | Mongoose `timestamps: true` | Record creation and modification timestamps |

---

## 2. Collection: `companyprofiles` (`CompanyProfile.js`)
One-to-one KYC & financial profile linked to a `User` (`bidder`).

| Field | Type | Constraints / Hooks | Description |
|---|---|---|---|
| `_id` | `ObjectId` | Primary Key (Auto) | Unique profile identifier |
| `userId` | `ObjectId` | `ref: 'User'`, Required, `unique` | Foreign key reference to `users._id` (1:1) |
| `companyName` | `String` | Required, `trim` | Registered legal name of business entity |
| `authorizedSignatory` | `String` | Required, `trim` | Name of authorized signatory |
| `address` | `String` | `trim`, default `''` | Registered business address |
| `pan` | `String` | 10 chars, `uppercase`, regex `/^[A-Z]{5}[0-9]{4}[A-Z]$/` | Corporate/Proprietor PAN |
| `entityType` | `String` | Auto-derived in `pre('save')` | Derived from 4th character of PAN (e.g., `C` = Company, `P` = Proprietor) |
| `gstin` | `String` | 15 chars, `uppercase`, regex | 15-character GSTIN; middle 10 chars validated against `pan` |
| `udyam` | `String` | `uppercase`, regex `/^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/` | MSME Udyam registration number |
| `ifsc` | `String` | 11 chars, `uppercase`, regex `/^[A-Z]{4}0[A-Z0-9]{6}$/` | Bank IFSC code (5th char must be `'0'`) |
| `panVerified` / `gstinVerified` / `ifscVerified` | `Boolean` | Default `false` | Server-set flags after deterministic regex verification |
| `turnoverFY1` / `turnoverFY2` / `turnoverFY3` | `Number` | `min: 0`, default `0` | 3-year annual turnover in ₹ Lakhs (FY 2023-24 to 2025-26) |
| `avgTurnover` | `Number` | Auto-computed in `pre('save')` | Mean of non-zero FY turnovers (rounded to 2 decimals) |
| `createdAt` / `updatedAt` | `Date` | Mongoose `timestamps: true` | Audit timestamps |

---

## 3. Collection: `vaultdocs` (`VaultDoc.js`)
Stores metadata and extracted identifiers for statutory PDF certificates uploaded to `server/uploads/`.

| Field | Type | Constraints / Hooks | Description |
|---|---|---|---|
| `_id` | `ObjectId` | Primary Key (Auto) | Unique document metadata ID |
| `userId` | `ObjectId` | `ref: 'User'`, Required, `index` | Foreign key reference to `users._id` (1:N) |
| `category` | `String` | Required, Enum(`GST`, `PAN`, `UDYAM`, `ISO`, `TURNOVER`, `OEM`, `STARTUP`) | GeM statutory certificate category |
| `title` | `String` | Required, `trim` | Human-readable document title |
| `fileName` | `String` | Required, `trim` | Timestamp-prefixed filename on disk |
| `filePath` | `String` | Required | Server path in `server/uploads/` |
| `fileSizeBytes` | `Number` | Required, `max: 10485760` (10 MB) | Uploaded PDF byte size (GeM portal limit) |
| `issueDate` | `Date` | Nullable | Certificate issue date |
| `validTill` | `Date` | Nullable | Certificate expiry date (null = no expiry) |
| `extractedPan` | `String` | `uppercase`, max 10 chars | First PAN matched from `pdf-parse` text |
| `extractedGstin` | `String` | `uppercase`, max 15 chars | First GSTIN matched from `pdf-parse` text |
| `status` | `String` | Enum(`verified`, `expiring`, `expired`), `pre('save')` | Expiry Gatekeeper status (`<0d` = expired, `<=30d` = expiring) |
| `createdAt` / `updatedAt` | `Date` | Mongoose `timestamps: true` | Audit timestamps |

---

## 4. Collection: `auditreports` (`AuditReport.js`)
Stores GeM tender compliance audit results, embedded clause evaluations, version history, and auto-drafted declarations.

| Field | Type | Constraints / Hooks | Description |
|---|---|---|---|
| `_id` | `ObjectId` | Primary Key (Auto) | Unique audit report ID |
| `userId` | `ObjectId` | `ref: 'User'`, Required, `index` | Foreign key reference to `users._id` (1:N); Compound Index `{ userId: 1, bidId: 1, createdAt: -1 }` |
| `bidId` | `String` | Required, `uppercase`, `trim` | GeM Bid Reference ID (e.g., `GEM/2026/B/5489210`) |
| `bidTitle` | `String` | Required, `trim` | Tender title |
| `department` | `String` | `trim`, default `''` | Procuring Ministry / Department |
| `bidEndDate` | `Date` | Nullable | Tender submission deadline |
| `minTurnoverLakhs` / `pastExperienceYears` | `Number` | `min: 0`, default `0` | AI/Preset-extracted eligibility thresholds |
| `mseExemptionApplicable` | `Boolean` | Default `false` | Whether Udyam MSME EMD exemption applies |
| `score` | `Number` | Required, `0..100`, default `0` | Calculated compliance readiness score |
| `status` | `String` | Enum(`Ready`, `Needs Action`, `High Risk`), `pre('save')` | `>=85`: Ready, `>=65`: Needs Action, `<65`: High Risk |
| `clauses` | `[clauseSchema]` | Embedded array (`_id: false`) | `{ code, title, requirement, evidence, status('pass'|'warn'|'fail'), pageRef, fixAction }` |
| `versions` | `[versionSchema]` | Embedded array (`_id: false`) | `{ version, score, timestamp, summary }` for v1 -> v2 re-verification tracking |
| `declarations` | `Object` | Embedded subdocument | `{ mii: String, nonBlacklisting: String, emd: String }` |
| `createdAt` / `updatedAt` | `Date` | Mongoose `timestamps: true` | Audit timestamps |

---

## 5. Collection: `buyerevaluations` (`BuyerEvaluation.js`)
Stores side-by-side multi-bidder screening matrices created by Government Buyers.

| Field | Type | Constraints / Indexes | Description |
|---|---|---|---|
| `_id` | `ObjectId` | Primary Key (Auto) | Unique evaluation matrix ID |
| `buyerId` | `ObjectId` | `ref: 'User'`, Required, `index` | Foreign key reference to `users._id` (`role: 'buyer'`); Unique Compound Index `{ buyerId: 1, bidId: 1 }` |
| `bidId` | `String` | Required, `uppercase`, `trim` | GeM Bid ID under evaluation |
| `category` | `String` | `trim`, default `''` | Tender category / title |
| `bidders` | `[bidderRowSchema]` | Embedded array (validated length `2..4`, `_id: false`) | `{ name, score, status('Qualified'|'Disqualified'), reason, panCheck, gstCheck, udyamCheck, turnoverLakhs, isoStatus, techStatus, emdStatus }` |
| `createdAt` / `updatedAt` | `Date` | Mongoose `timestamps: true` | Evaluation timestamps |
