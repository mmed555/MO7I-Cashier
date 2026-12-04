/**
 * PM2 process file for aaPanel VPS (cashier.mo7i.cloud).
 * Ports: web 3100, API 8101 (avoid collision with seha :3000).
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
      name: "mo7i-cashier-api",
      cwd: "/www/wwwroot/cashier.mo7i.cloud/apps/backend",
      script: "/www/server/php/84/bin/php",
      args: "artisan serve --host=127.0.0.1 --port=8101",
      interpreter: "none",
      env: {
        APP_ENV: "production",
      },
      max_memory_restart: "512M",
    },
  ],
};
