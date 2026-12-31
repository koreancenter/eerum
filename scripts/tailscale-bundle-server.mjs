#!/usr/bin/env node
/**
 * Minimal, zero-dependency Tailscale Serve companion server for eerum Workspace Bundles.
 *
 * Security design:
 *  - Binds strictly to 127.0.0.1 by default (expose only via `tailscale serve`).
 *  - Stores a single fixed filename inside `--dir` (no path traversal surface).
 *  - Writes atomically (temp file -> fsync -> rename).
 *  - Explicit CORS allowlist (`--origin`, default https://eerum.goguma.app).
 *  - Optional Bearer token via `EERUM_BUNDLE_TOKEN` env var (timing-safe comparison).
 *
 * Quick start on your Main PC:
 *   EERUM_BUNDLE_TOKEN="your-random-token" \
 *   node scripts/tailscale-bundle-server.mjs --dir "$HOME/eerum-backup" --port 8787
 *
 * Expose privately over HTTPS on your Tailscale network:
 *   tailscale serve --https=443 http://127.0.0.1:8787
 *
 * Then use `https://<machine-name>.<tailnet>.ts.net/bundle` inside eerum!
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const BUNDLE_FILENAME = 'eerum-workspace.eerum-bundle.json';
const MAX_BODY_BYTES = 50 * 1024 * 1024; // 50 MB

function getArgValue(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return fallback;
}

const port = Number(getArgValue('--port', process.env.PORT || '8787'));
const host = getArgValue('--host', '127.0.0.1');
const targetDir = path.resolve(getArgValue('--dir', path.join(os.homedir(), 'eerum-backup')));
const allowedOrigins = new Set(
  getArgValue('--origin', 'https://eerum.goguma.app')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);
const requiredToken = (process.env.EERUM_BUNDLE_TOKEN || '').trim();

fs.mkdirSync(targetDir, { recursive: true });
const bundleFilePath = path.join(targetDir, BUNDLE_FILENAME);

function isAuthorized(req) {
  if (!requiredToken) return true;
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return false;
  const supplied = auth.slice(7).trim();
  const a = Buffer.from(supplied);
  const b = Buffer.from(requiredToken);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Cache-Control');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function writeFileAtomically(filePath, content) {
  const tmpPath = `${filePath}.tmp.${Date.now().toString(36)}.${crypto.randomBytes(4).toString('hex')}`;
  const fd = fs.openSync(tmpPath, 'w', 0o600);
  try {
    fs.writeFileSync(fd, content, 'utf-8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, filePath);
}

const server = http.createServer((req, res) => {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://${host}:${port}`);

  if (reqUrl.pathname === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        status: 'ok',
        service: 'eerum-tailscale-bundle-server',
        hasBundle: fs.existsSync(bundleFilePath),
        authRequired: Boolean(requiredToken),
      })
    );
    return;
  }

  if (reqUrl.pathname !== '/bundle' && reqUrl.pathname !== `/${BUNDLE_FILENAME}`) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found. Use /bundle.' }));
    return;
  }

  if (!isAuthorized(req)) {
    res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Unauthorized' }));
    return;
  }

  if (req.method === 'GET') {
    if (!fs.existsSync(bundleFilePath)) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Bundle not uploaded yet.' }));
      return;
    }
    const data = fs.readFileSync(bundleFilePath);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': String(data.byteLength),
    });
    res.end(data);
    return;
  }

  if (req.method === 'PUT') {
    const chunks = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      totalBytes += chunk.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        aborted = true;
        res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Bundle exceeds 50 MB limit.' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      const bodyText = Buffer.concat(chunks).toString('utf-8');
      try {
        const parsed = JSON.parse(bodyText);
        const fmt = parsed?.format || parsed?.manifest?.format;
        if (
          fmt !== 'eerum_workspace_bundle_v1' &&
          fmt !== 'eerum_workspace_bundle_encrypted_v1'
        ) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Unrecognized eerum workspace bundle format.' }));
          return;
        }
        writeFileAtomically(bundleFilePath, bodyText);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: true, bytesWritten: totalBytes, file: BUNDLE_FILENAME }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Malformed JSON body.' }));
      }
    });
    return;
  }

  res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'Method not allowed.' }));
});

server.requestTimeout = 30_000;
server.headersTimeout = 10_000;

server.listen(port, host, () => {
  console.log(`eerum Tailscale bundle server listening on http://${host}:${port}/bundle`);
  console.log(`Storage file: ${bundleFilePath}`);
  console.log(`Allowed origins: ${Array.from(allowedOrigins).join(', ')}`);
  console.log(`Bearer auth: ${requiredToken ? 'enabled (EERUM_BUNDLE_TOKEN)' : 'disabled (tailnet ACL only)'}`);
});
