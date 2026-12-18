# SIP-Environment-monitor

AI-powered ESP32 Environmental Monitoring & Health Impact Dashboard backed by Cloudflare Workers + D1 and deployed on Vercel.

## Vercel Deployment Setup
1. Import `deependrasinghsolanki03-alt/SIP-Environment-monitor` into Vercel (Framework Preset: **Vite**).
2. Add these **Environment Variables** in Vercel Project Settings:
   - `CLOUDFLARE_WORKER_URL` = `https://smart-environment-api.deependrasinghsolanki03.workers.dev`
   - `DEVICE_TOKEN` = *(your private Cloudflare Worker `DEVICE_TOKEN` secret)*
3. Deploy — `/api/v1/*` routes securely through `api/proxy.js` on Vercel without exposing secrets to the browser.
4. For the **AI Health Impact Advisor**, add `GROQ_API_KEY` (recommended free tier) or `GEMINI_API_KEY` in **Cloudflare Worker → `smart-environment-api` → Settings → Variables and Secrets**.

## Local Live Development
Create `.env.local` (gitignored) from `.env.example` and run:
```bash
npm install
npm run dev
```
