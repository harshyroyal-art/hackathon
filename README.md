# TraceBack — The Lost & Found Detective

An AI-assisted campus Lost & Found platform that connects lost-item reports with found-item submissions using transparent deterministic matching, optional Google Gemini analysis, private ownership verification, and in-app recovery notifications.

## Problem Solved

In universities, public spaces, and large events, lost and found reports are fragmented across notice boards, chats, and front desks. TraceBack unifies Lost and Found intake into a single workflow, surfaces explainable potential matches, protects sensitive contact details until ownership is verified, and tracks every step from intake to recovery.

## Agentic Workflow

Every report and claim moves through four clearly separated backend services (`server/src/agents/`):

1. **Intake Agent (`intakeAgent.ts`)**: Validates & sanitizes inputs, extracts structured keywords, generates verification prompts, and optionally calls Google Gemini (`gemini-2.5-flash`) to analyze descriptions and uploaded images.
2. **Matching Agent (`matchingAgent.ts`)**: Compares new reports against opposite-type open reports using deterministic rules (category, keyword overlap, campus zone proximity, temporal plausibility) plus optional Gemini semantic scoring. Scores are indicative only (capped at 98%) and never prove ownership.
3. **Verification Assistant (`verificationAssistant.ts`)**: Prepares category-specific ownership questions and review context for the finder or authorized reviewer. Claims are never auto-approved by AI.
4. **Notification Service (`notificationService.ts`)**: Records in-app notifications for potential matches (`match`) and claim updates (`claim_submitted`, `claim_approved`, `claim_rejected`).

## Architecture & Google Services

- **Frontend**: React + Vite + TypeScript (`client/`), served statically by Express in production.
- **Backend**: Node.js + Express + TypeScript (`server/`), listening on `0.0.0.0:$PORT` (default `8080`).
- **Google Cloud Run**: Primary containerized deployment (`Dockerfile`).
- **Google Firestore & Firebase Auth**: Persistent storage for reports, matches, claims, and notifications, plus ID token verification in production.
- **Google Cloud Storage (GCS)**: Persistent image storage in production (no local container disk writes).
- **Google Gemini API (`@google/genai`)**: Optional AI-assisted tag extraction, image summarization, and semantic match explanation.

## Demo Mode vs. Production Mode

- **Demo Mode (`DEMO_MODE=true` or no Firebase credentials)**: Uses an in-memory store pre-seeded with non-PII campus sample data, deterministic matching, and a Demo Persona Switcher (`Alex Rivera`, `Samira Patel`, `Campus Desk Reviewer`) so the full two-party claim and approval flow can be tested immediately. Demo mode explicitly displays a banner and resets on server restart.
- **Production Mode (`DEMO_MODE=false` with Firebase/GCP config)**: Uses Firestore, Firebase Auth token verification, optional GCS image uploads, and optional Gemini AI.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
2. Copy `.env.example` to `.env` and configure variables as needed (defaults to Demo Mode).
3. Run development servers (Frontend `:5173` + Backend `:8080`):
   ```bash
   npm run dev
   ```
4. Build and run production bundle locally:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

## Running Automated Tests

```bash
npm test
```

Tests cover:
1. Deterministic matching & scoring logic (`server/tests/matching.test.ts`).
2. Input validation, sanitization, and image upload limits (`server/tests/validation.test.ts`).
3. Authorization, private contact protection, claim approval/rejection, and notifications (`server/tests/claims_auth.test.ts`).

## Google Cloud Run Deployment

### Prerequisites
- A Google Cloud project with billing enabled.
- Enable APIs:
  ```bash
  gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com firestore.googleapis.com storage.googleapis.com secretmanager.googleapis.com
  ```
- Create a Firestore database (Native mode) and a GCS bucket (optional, for image uploads) in Firebase / Google Cloud Console.
- Store `GEMINI_API_KEY` and (if needed) `FIREBASE_SERVICE_ACCOUNT_JSON` in Google Secret Manager.

### Deploy to Cloud Run
```bash
gcloud run deploy traceback \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,DEMO_MODE=false,FIREBASE_PROJECT_ID=YOUR_PROJECT_ID,GCS_BUCKET_NAME=YOUR_BUCKET_NAME" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```
*(If deploying without Firebase/Firestore configured yet, set `DEMO_MODE=true` to run the public Demo Mode on Cloud Run.)*

## Security & Privacy Considerations

- **No secrets in frontend or Git**: `.env`, service account JSONs, and keys are excluded via `.gitignore`.
- **Contact & claim privacy**: Public report listings strip `contactInfo`. Contact details are only returned to the report owner, an authorized reviewer, or a claimant whose claim has been explicitly `approved`.
- **Upload restrictions**: Image uploads are kept in memory (never written to container disk) and restricted to JPEG, PNG, and WebP up to 5 MB.
- **Honest limitations**:
  - In-app notifications only (no email/SMS delivery implemented).
  - Demo Mode data is ephemeral (in-memory) and uses a client-selectable demo persona header; production requires Firebase Auth.
  - GCS signed URLs expire after 7 days.
