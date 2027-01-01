# Admin Dashboard - Environment Setup

## Required Environment Variables

To run the admin dashboard, you **MUST** configure the following environment variable:

### `VITE_ADMIN_API_KEY` (REQUIRED)
This is the password used to access the admin dashboard. 

**Important Notes:**
- Must start with `VITE_` prefix (required by Vite to expose it to the browser)
- This is a simple authentication mechanism for the admin panel
- Keep this value secret and secure

---

## Local Development Setup

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` and set your admin password:
   ```env
   VITE_ADMIN_API_KEY=your-secure-password-here
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

---

## Production Deployment (Cloudflare Pages)

### Adding Environment Variables:

1. Go to your Cloudflare Dashboard
2. Navigate to: **Pages** → **mediswitch-admin-dashboard** → **Settings** → **Environment Variables**
3. Add the following variable for **Production** environment:
   - **Variable name:** `VITE_ADMIN_API_KEY`
   - **Value:** Your secure admin password (e.g., `MediSwitch@2026!Admin`)

4. **IMPORTANT:** Click "Save" and then trigger a new deployment for changes to take effect.

### Triggering a New Deployment:
- Option 1: Push any change to your `main` branch
- Option 2: Use Cloudflare Pages "Retry deployment" button

---

## Current Deployment Status

- **Dashboard URL:** https://mediswitch-admin-dashboard.pages.dev/
- **Backend API:** https://mediswitch-api.m-m-lotfy-88.workers.dev/

---

## Troubleshooting

**Problem:** "VITE_ADMIN_API_KEY not configured" error

**Solution:** 
1. Verify the environment variable is set in Cloudflare Pages Settings
2. Make sure it starts with `VITE_` prefix
3. Redeploy the application after adding the variable
