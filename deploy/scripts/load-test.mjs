#!/usr/bin/env node
/**
 * Teste de carga leve contra a API do LSM.
 *
 * Uso:
 *   BASE_URL=http://localhost:3000/api/v1 \
 *   EMAIL=admin@lsm.local PASSWORD=... \
 *   CONCURRENCY=20 REQUESTS=200 node deploy/scripts/load-test.mjs
 */

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000/api/v1';
const EMAIL = process.env.EMAIL;
const PASSWORD = process.env.PASSWORD;
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 20);
const REQUESTS = Number(process.env.REQUESTS ?? 200);

if (!EMAIL || !PASSWORD) {
  console.error('Defina EMAIL e PASSWORD.');
  process.exit(2);
}

async function login() {
  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });

  if (!response.ok) {
    throw new Error(`login falhou: ${response.status} ${await response.text()}`);
  }

  const cookie = response.headers.getSetCookie?.()[0] ?? response.headers.get('set-cookie');

  if (!cookie) {
    throw new Error('login não retornou cookie de sessão');
  }

  return cookie.split(';')[0];
}

const endpoints = [
  '/servers?pageSize=100',
  '/dashboard',
  '/jobs?pageSize=20',
  '/updates',
  '/health/ready',
];

const cookie = await login();
const latencies = [];
let errors = 0;
let index = 0;

async function worker() {
  while (index < REQUESTS) {
    const current = index++;
    const endpoint = endpoints[current % endpoints.length];
    const started = performance.now();

    try {
      const response = await fetch(`${BASE_URL}${endpoint}`, {
        headers: { cookie },
      });

      if (!response.ok) {
        errors += 1;
      }
    } catch {
      errors += 1;
    }

    latencies.push(performance.now() - started);
  }
}

const started = performance.now();
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
const total = performance.now() - started;

latencies.sort((a, b) => a - b);

function percentile(p) {
  const position = Math.ceil((p / 100) * latencies.length) - 1;
  return latencies[Math.max(0, position)] ?? 0;
}

console.log(
  JSON.stringify(
    {
      baseUrl: BASE_URL,
      concurrency: CONCURRENCY,
      requests: REQUESTS,
      errors,
      totalMs: Math.round(total),
      requestsPerSecond: Number((REQUESTS / (total / 1000)).toFixed(1)),
      p50Ms: Number(percentile(50).toFixed(1)),
      p95Ms: Number(percentile(95).toFixed(1)),
      p99Ms: Number(percentile(99).toFixed(1)),
    },
    null,
    2,
  ),
);

process.exit(errors > 0 ? 1 : 0);
