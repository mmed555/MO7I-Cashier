/**
 * PM2 process file for aaPanel VPS (cashier.mo7i.cloud).
 * - Web (Next.js): 127.0.0.1:3100
 * - API (Laravel): served by Nginx + PHP-FPM 8.4 on 127.0.0.1:8101 (never via php artisan serve)
 * - Queue Worker: Laravel Redis queue worker running as www
 */
module.exports = {
  apps: [
    {
      name: "mo7i-cashier-web",
      cwd: "/www/wwwroot/cashier.mo7i.cloud/apps/web",
      script: "/www/wwwroot/cashier.mo7i.cloud/node_modules/next/dist/bin/next",
      args: "start -p 3100 -H 127.0.0.1",
      env: {
        NODE_ENV: "production",
        PORT: "3100",
        BACKEND_ORIGIN: "http://127.0.0.1:8101",
      },
      max_memory_restart: "1G",
    },
    {
      name: "mo7i-cashier-queue",
      cwd: "/www/wwwroot/cashier.mo7i.cloud/apps/backend",
      script: "/usr/sbin/runuser",
      args: "-u www -- /www/server/php/84/bin/php artisan queue:work redis --sleep=3 --tries=3 --max-time=3600 --memory=256",
      interpreter: "none",
      autorestart: true,
      env: {
        APP_ENV: "production",
      },
      max_memory_restart: "384M",
    },
  ],
};
