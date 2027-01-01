#!/usr/bin/env node
/**
 * One-time Google OAuth helper for GSC URL Inspection Monitor.
 * Unlocks ALL Search Console properties owned by the signed-in Google account in 1 login.
 *
 * Usage:
 *   node auth-oauth.mjs /path/to/google-oauth-client-secret.json
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { execFileSync } from "node:child_process";

const clientJsonPath = process.argv[2];
const outPath =
  process.env.GSC_OAUTH_PATH || path.resolve("./credentials/gsc-oauth.json");

if (!clientJsonPath || !fs.existsSync(clientJsonPath)) {
  console.error("Usage: node auth-oauth.mjs /path/to/client_secret_xxx.json");
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(clientJsonPath, "utf8"));
const cfg = raw.installed || raw.web;
if (!cfg?.client_id || !cfg?.client_secret) {
  console.error("Invalid Google OAuth client JSON (missing installed/web client_id/client_secret)");
  process.exit(1);
}

const port = 8793;
const redirectUri = `http://127.0.0.1:${port}/callback`;

const authUrl =
  "https://accounts.google.com/o/oauth2/v2/auth?" +
  new URLSearchParams({
    client_id: cfg.client_id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/webmasters.readonly",
    access_type: "offline",
    prompt: "consent",
  }).toString();

console.log("\nOpen this URL in your browser and sign in with your Google Search Console owner account:\n");
console.log(authUrl + "\n");

const server = http.createServer((req, res) => {
  const url = new URL(req.url, redirectUri);
  if (url.pathname !== "/callback") {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const code = url.searchParams.get("code");
  if (!code) {
    res.writeHead(400);
    res.end("Missing code parameter");
    return;
  }

  try {
    const body = new URLSearchParams({
      code,
      client_id: cfg.client_id,
      client_secret: cfg.client_secret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }).toString();
    const tokenRes = JSON.parse(
      execFileSync(
        "curl",
        [
          "-sS",
          "--max-time",
          "15",
          "-X",
          "POST",
          "https://oauth2.googleapis.com/token",
          "-H",
          "Content-Type: application/x-www-form-urlencoded",
          "-d",
          body,
        ],
        { encoding: "utf8" }
      )
    );
    if (!tokenRes.refresh_token) {
      throw new Error("No refresh_token returned: " + JSON.stringify(tokenRes));
    }
    fs.mkdirSync(path.dirname(outPath), { recursive: true, mode: 0o700 });
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          client_id: cfg.client_id,
          client_secret: cfg.client_secret,
          refresh_token: tokenRes.refresh_token,
          savedAt: new Date().toISOString(),
        },
        null,
        2
      ),
      { mode: 0o600 }
    );
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Success! GSC OAuth token saved. You can close this tab.");
    console.log(`Saved OAuth refresh token to ${outPath}`);
    server.close();
  } catch (e) {
    res.writeHead(500);
    res.end("Token exchange failed: " + String(e));
    console.error(e);
    server.close();
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Listening on ${redirectUri} ...`);
});
