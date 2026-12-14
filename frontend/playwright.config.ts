import { defineConfig } from '@playwright/test'
import { loadEnvFile } from 'node:process'
import { randomBytes } from 'node:crypto'
loadEnvFile('../.env')
if (!process.env.DEMO_PASSWORD) throw new Error('Configure DEMO_PASSWORD in .env first.')
export default defineConfig({
  workers: 1,
  timeout: 90000,
  webServer: [
    {
      command:
        'uv run alembic upgrade head && uv run python -m app.scripts.import_infrastructure && uv run python -m app.scripts.seed_demo && uv run uvicorn app.main:app --port 8001',
      cwd: '../backend',
      env: {
        DB_NAME: 'bike_e2e',
        ENVIRONMENT: 'test',
        DB_HOST: '127.0.0.1',
        UPLOAD_DIR: 'uploads/e2e',
        LOGIN_LIMIT: '200',
        JWT_SECRET: randomBytes(40).toString('hex'),
        SECURE_COOKIE: 'false',
      },
      url: 'http://127.0.0.1:8001/api/v1/ready',
      timeout: 120000,
    },
    {
      command: 'npm run dev -- --port 5174 --host 127.0.0.1 --strictPort',
      env: { API_TARGET: 'http://127.0.0.1:8001' },
      url: 'http://127.0.0.1:5174',
      reuseExistingServer: true,
    },
  ],
  use: {
    baseURL: 'http://127.0.0.1:5174',
    channel: process.env.PW_CHANNEL || 'chrome',
    viewport: { width: 1440, height: 980 },
    screenshot: 'only-on-failure',
  },
})
