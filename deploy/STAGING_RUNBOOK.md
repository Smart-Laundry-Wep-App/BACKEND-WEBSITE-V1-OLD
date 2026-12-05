# SCA Smart Laundry — Staging Deployment, Backup & Restore Runbook

## 1. Staging Topology
- **MySQL 8.0**: Dedicated database (`sca_smart_laundry_staging`) with InnoDB UTF8MB4, persistent volume, daily backup.
- **Backend API (`BACKEND`)**: Node.js >= 20 LTS (`NODE_ENV=production`), connects to MySQL pool, enforces `JWT_SECRET` >= 32 chars, `HttpOnly` cookies, rate limiting, and Midtrans Sandbox (`MIDTRANS_IS_PRODUCTION=false`).
- **Web Admin (`FRONTEND-WEBSITE-main`)**: Next.js `16.5.0` SSR + `/api/*` same-origin reverse proxy rewrite to Backend, `middleware.ts` server-side session guard.
- **Reverse Proxy (`nginx.staging.conf`)**: TLS termination (Certbot/ACM), HSTS, `X-Forwarded-Proto` forwarding.
- **Mobile Release Build**: Signed Android APK/AAB (`applicationId: com.scasmartlaundry.app`) built with `--dart-define=API_BASE_URL=https://api-staging.scasmartlaundry.id/api`.

## 2. Database Migration & Verification
```bash
npm run migrate
```
- Creates schema tables (`001_initial_schema.sql`), imports `db.json` inside a transaction if tables are empty, and compares source vs MySQL row counts.

## 3. Automated Backup & Restore Procedure
### Backup (Scheduled Daily via Cron / Task Scheduler)
1. **Logical JSON snapshot:**
   ```bash
   npm run backup
   ```
   Output stored in `BACKEND/backups/mysql-backup-<timestamp>.json`.
2. **Native SQL dump (recommended for production/staging):**
   ```bash
   mysqldump -h "$DB_HOST" -u "$DB_USER" -p --single-transaction --routines --triggers "$DB_NAME" > "backups/sca-staging-$(date +%F).sql"
   ```

### Restore & Rollback
1. **From SQL dump:**
   ```bash
   mysql -h "$DB_HOST" -u "$DB_USER" -p "$DB_NAME" < backups/sca-staging-YYYY-MM-DD.sql
   ```
2. **From logical snapshot (`restore.js`):**
   ```bash
   node src/scripts/restore.js backups/mysql-backup-<timestamp>.json --force
   ```

## 4. Monitoring & Health Verification
- Poll `GET https://api-staging.scasmartlaundry.id/api/health` every 60s -> expects `200 OK` and `data.database === "mysql_connected"`.
- Forward stdout/stderr JSON logs to centralized log sink (Grafana Loki / CloudWatch / Datadog) and configure Sentry DSN on Backend and Next.js before public launch.
