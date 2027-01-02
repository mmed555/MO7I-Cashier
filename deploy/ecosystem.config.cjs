/**
 * PM2 process file for aaPanel VPS (cashier.mo7i.cloud).
 * - Web (Next.js): 127.0.0.1:3100, running as unprivileged WEB_USER (default: www; recommended: mo7i-web)
 * - API (Laravel): served by Nginx + PHP-FPM 8.4 on 127.0.0.1:8101 (never via php artisan serve)
 * - Queue Worker: Laravel Redis queue worker running as APP_USER (default: www)
 *
 * Security (MO7I-SEC-015): When PM2 is started as root (legacy aaPanel default),
 * both processes drop privileges via /usr/sbin/runuser before executing app code.
 * When PM2 is run by a dedicated non-root deploy user, processes execute directly
 * without root privileges (see deploy/README.md for one-time VPS user setup).
 */
const APP_ROOT = process.env.APP_ROOT || "/www/wwwroot/cashier.mo7i.cloud";
const WEB_USER = process.env.WEB_USER || "www";
const APP_USER = process.env.APP_USER || "www";
const NODE_BIN = process.env.NODE_BIN || process.execPath;
const PHP_BIN = process.env.PHP_BIN || "/www/server/php/84/bin/php";
const NEXT_BIN = `${APP_ROOT}/node_modules/next/dist/bin/next`;
const IS_ROOT = typeof process.getuid === "function" && process.getuid() === 0;
const CURRENT_USER = process.env.USER || process.env.LOGNAME || "";

function assertUnixUser(name, label) {
  if (!/^[a-z_][a-z0-9_-]*[$]?$/.test(name)) {
    throw new Error(`Invalid ${label} user name: ${name}`);
  }
}

assertUnixUser(WEB_USER, "WEB_USER");
assertUnixUser(APP_USER, "APP_USER");

const webApp = IS_ROOT
  ? {
      script: "/usr/sbin/runuser",
      args: [
        "-u",
        WEB_USER,
        "--",
        "/usr/bin/env",
        "NODE_ENV=production",
        "PORT=3100",
        "BACKEND_ORIGIN=http://127.0.0.1:8101",
        `HOME=${process.env.WEB_HOME || "/tmp"}`,
        NODE_BIN,
        NEXT_BIN,
        "start",
        "-p",
        "3100",
        "-H",
        "127.0.0.1",
      ],
      interpreter: "none",
    }
  : {
      script: NEXT_BIN,
      args: ["start", "-p", "3100", "-H", "127.0.0.1"],
      interpreter: NODE_BIN,
    };

const queueApp = IS_ROOT
  ? {
      script: "/usr/sbin/runuser",
      args: [
        "-u",
        APP_USER,
        "--",
        "/usr/bin/env",
        "APP_ENV=production",
        PHP_BIN,
        "artisan",
        "queue:work",
        "redis",
        "--sleep=3",
        "--tries=3",
        "--max-time=3600",
        "--memory=256",
      ],
      interpreter: "none",
    }
  : CURRENT_USER === APP_USER
    ? {
        script: PHP_BIN,
        args: [
          "artisan",
          "queue:work",
          "redis",
          "--sleep=3",
          "--tries=3",
          "--max-time=3600",
          "--memory=256",
        ],
        interpreter: "none",
      }
    : {
        script: "/usr/bin/sudo",
        args: [
          "-n",
          "-u",
          APP_USER,
          "/usr/bin/env",
          "APP_ENV=production",
          PHP_BIN,
          "artisan",
          "queue:work",
          "redis",
          "--sleep=3",
          "--tries=3",
          "--max-time=3600",
          "--memory=256",
        ],
        interpreter: "none",
      };

module.exports = {
  apps: [
    {
      name: "mo7i-cashier-web",
      cwd: `${APP_ROOT}/apps/web`,
      ...webApp,
      autorestart: true,
      env: {
        NODE_ENV: "production",
        PORT: "3100",
        BACKEND_ORIGIN: "http://127.0.0.1:8101",
      },
      max_memory_restart: "1G",
    },
    {
      name: "mo7i-cashier-queue",
      cwd: `${APP_ROOT}/apps/backend`,
      ...queueApp,
      autorestart: true,
      env: {
        APP_ENV: "production",
      },
      max_memory_restart: "384M",
    },
  ],
};
