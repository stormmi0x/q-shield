# Publish Q-Shield Live for $0 (No Credit Card Required)

You can publish **Q-Shield** to a real public HTTPS URL for **$0/month** using **Render** (Backend) + **Vercel** (Frontend), both connected directly to your GitHub repo (`abinSTORM/q-shield`).

---

## Step 1 — Publish the Backend API Free on Render (~3 minutes)

1. Go to **https://render.com** and click **Get Started for Free** → **Sign in with GitHub**.
2. Click **New +** → **Blueprint** (or **Web Service**).
3. Select your repository: **`abinSTORM/q-shield`**.
   - If using **Blueprint**: Render automatically reads `render.yaml` and sets everything up for you! Click **Apply**.
   - If using **Web Service** manually:
     - **Root Directory:** `backend`
     - **Runtime:** `Python 3`
     - **Build Command:** `pip install -r requirements.txt`
     - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
     - **Instance Type:** `Free`
4. Wait ~2 minutes for the build to finish. Copy your live backend URL — it will look like:
   `https://q-shield-api.onrender.com`
5. Test it by opening `https://q-shield-api.onrender.com/api/v1/health` in your browser (you should see `{"status":"ok", ...}`).

---

## Step 2 — Publish the Frontend Website Free on Vercel (~2 minutes)

1. Go to **https://vercel.com** and click **Sign Up** → **Continue with GitHub**.
2. Click **Add New…** → **Project** and import **`abinSTORM/q-shield`**.
3. Change **Root Directory** to **`frontend`** (click **Edit** next to Root Directory and pick `frontend`).
4. Open **Environment Variables** and add ONE variable:
   - **Key:** `NEXT_PUBLIC_API_URL`
   - **Value:** `https://q-shield-api.onrender.com` *(paste your exact Render URL from Step 1 — no trailing slash!)*
5. Click **Deploy**!
6. In ~1 minute, Vercel gives you your live public HTTPS link, e.g.:
   **`https://q-shield.vercel.app`**

*(CORS is already pre-configured in `render.yaml` to allow any `https://*.vercel.app` domain automatically!)*

---

## Good to Know About the $0 Free Tier
- **Render Free Tier** puts the backend to sleep after 15 minutes with no visitors, and wakes it up automatically (~30s) when someone opens your site. Q-Shield's top bar handles this gracefully (`Waking Free Server…`) and automatically reconnects!
- **Auto-updates:** Every time you push code to `abinSTORM/q-shield`, both Render and Vercel automatically rebuild and update your live site for free.
