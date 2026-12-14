import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const commit = process.argv[2];
const compose = (...args) => docker("compose", "--profile", "deployment", ...args);

// Compose configuration and child diagnostics can contain credentials.
function docker(...args) {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

let step = "Check the synchronized package.json and release commit.";
let initialized = false;
try {
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  if (!version || !/^[a-f0-9]{40,64}$/.test(commit)) throw new Error();

  step = "Check Docker, the running daemon and Docker Compose.";
  docker("version", "--format", "{{.Server.Version}}");
  compose("version");

  step = "Check Compose configuration, POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD and ports.";
  const { services } = JSON.parse(compose("config", "--format", "json"));
  const db = services.postgres.environment;
  if (![db.POSTGRES_USER, db.POSTGRES_DB].every(value => /^\w+$/.test(value)) ||
      !/^[\w.~-]+$/.test(db.POSTGRES_PASSWORD)) throw new Error();

  const { SESSION_SECRET, APP_ORIGIN } = services.app.environment;
  step = "Set SESSION_SECRET to at least 32 non-padding characters.";
  if (SESSION_SECRET.trim().length < 32) throw new Error();
  step = "Set APP_ORIGIN to the exact HTTP(S) browser origin without a trailing slash.";
  const url = new URL(APP_ORIGIN);
  if (!["http:", "https:"].includes(url.protocol) || url.origin !== APP_ORIGIN) throw new Error();

  console.log(`Building app and init for v${version} (${commit})...`);
  step = "Build failed. Check docker compose --profile deployment build app init.";
  compose("build", "app", "init");

  console.log("Waiting for PostgreSQL...");
  step = "Check PostgreSQL health and POSTGRES_PORT.";
  compose("up", "-d", "--wait", "--wait-timeout", "90", "postgres");

  console.log("Running migrations and seed...");
  step = "Initialization failed. Check database credentials and inspect init logs privately.";
  compose("up", "--no-deps", "--force-recreate", "--exit-code-from", "init", "init");
  initialized = true;

  console.log("Recreating app and waiting for health check...");
  step = "Check APP_PORT and app health with docker compose --profile deployment ps -a.";
  compose("up", "--no-deps", "--force-recreate", "-d", "--wait", "--wait-timeout", "120", "app");

  console.log(`Deployment succeeded
Version: ${version}
Source: origin/release
Commit: ${commit}
URL: ${url.origin}
Database initialization: succeeded
Application: healthy`);
} catch {
  console.error(`Deployment failed. ${initialized ? "Database initialization succeeded. " : ""}${step}`);
  process.exitCode = 1;
}
