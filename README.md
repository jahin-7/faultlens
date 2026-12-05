# FaultLens

Machine-failure risk from six operating readings, with verified evaluation results. A university demo built on the synthetic UCI AI4I 2020 dataset — not a validated industrial safety system.

- `backend/` — FastAPI: trained model (faultlens-0.3.0), predictions (one machine or CSV), verified metrics, demo accounts and saved history (local SQLite), Ask FaultLens assistant (Groq, OpenAI-compatible; grounded in the model's own files).
- `frontend/` — Next.js 16 app: a public landing page and sign-in/sign-up at `/`, then the dashboard behind sign-in: Overview (`/overview`), Machines, Analyze data (manual entry, then CSV), Simulator (demo rules only), Alerts (sample), Model Lab, History.
- `ml/` — exported Kaggle artifacts and the reference-ranges script. `notebooks/` — the Kaggle training notebooks (v1–v3, telemetry).

## Screenshots

**Landing page**: the hero card cycles through sample machines while the gauge sweeps to each one's risk.

![FaultLens landing page](assets/screenshots/landing.png)

| | |
| --- | --- |
| ![Overview: the machine that needs inspection, ranked fleet](assets/screenshots/overview.png) | ![Machine detail: gauge, physics checks, readings and history](assets/screenshots/machine-detail.png) |
| **Overview**: which machine needs you now | **Machine detail**: why it's at risk |
| ![Analyze data: score one machine live](assets/screenshots/analyze.png) | ![Model Lab: held-out test results with confidence intervals](assets/screenshots/model-lab.png) |
| **Analyze data**: score a machine live, or upload a CSV | **Model Lab**: every test metric, with 95% confidence intervals |
| ![Sign in with a one-click demo account](assets/screenshots/sign-in.png) | ![Overview in dark mode](assets/screenshots/overview-dark.png) |
| **Sign in**: or use the one-click demo account | **Dark mode** |

## Run it locally

```bash
# 1. Backend (Python 3.9+), from backend/
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env            # then add ASSISTANT_API_KEY for the assistant
.venv/bin/uvicorn app.main:app --port 8000

# 2. Frontend (Node 20+), from frontend/ in a second terminal
npm install
npm run dev:https                # https://localhost:3000 (HTTPS only, HSTS on)
# or: npm run dev                # http://localhost:3000 (set FAULTLENS_SECURE_COOKIES= in backend/.env)
```

HTTPS uses a self-signed certificate in `frontend/certificates/` (git-ignored, created with openssl, not added to your system trust store). Chrome shows a one-time warning on first visit; proceed to continue. Regenerate it with:

```bash
cd frontend && openssl req -x509 -newkey rsa:2048 -nodes -days 365 -keyout certificates/localhost-key.pem \
  -out certificates/localhost.pem -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

The frontend proxies `/api/*` to `http://127.0.0.1:8000` (override with `FAULTLENS_API_URL`).

The trained model (`ml/artifacts/ai4i/faultlens_model.joblib`, scikit-learn 1.6.1) is included, so the app runs straight after cloning. Install the pinned `requirements.txt`; a different scikit-learn version may refuse to load it.

## Demo account

The sign-in page has a **Use demo account** button that signs into a shared local account (`demo@faultlens.local`) with no password; its real password is random and never shown. Turn it off with `FAULTLENS_DEMO_LOGIN=0` in `backend/.env`.

## Security and secrets

- The assistant's API key lives only in `backend/.env` (mode 600, git-ignored). The frontend has no secrets: no `NEXT_PUBLIC_` variables, no `process.env` in client code, and the built bundle contains no key or API host.
- Browser responses carry a Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and a locked-down Permissions-Policy; HSTS and `upgrade-insecure-requests` are added when `FORCE_HTTPS=1` (set by `dev:https`).
- Session cookies are HttpOnly, SameSite=Lax and Secure (`FAULTLENS_SECURE_COOKIES=1`); passwords are PBKDF2-SHA256 hashed.
- Light, dark and system themes are available from the sidebar.

## Checks

```bash
cd backend && .venv/bin/python -m pytest -q          # API, accounts, assistant (mocked)
cd frontend && npm run lint && npm test && npm run build
```

## What is real and what is simulated

| Real (from the trained model / exported evaluation) | Simulated (labelled in the UI) |
|---|---|
| Every failure probability, decision and model version | The six demo machines' readings and trends |
| Model Lab metrics, confidence intervals, history | Sample alerts and timestamps |
| Analyze data results (manual and CSV) | The Simulator's 0–100 risk index (illustrative rules) |

Dataset: Matzka, S. (2020). AI4I 2020 Predictive Maintenance Dataset. UCI Machine Learning Repository. DOI 10.24432/C5HS5C.
