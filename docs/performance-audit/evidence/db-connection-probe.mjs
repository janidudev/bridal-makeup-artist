// Read-only probe of database connection cost. Runs only `select 1`; prints no credentials.
// usage: node --env-file=.env db-connection-probe.mjs decompose
//        node --env-file=.env db-connection-probe.mjs idle <idle_timeout_seconds> <gap,gap,...> [max_lifetime_seconds]
import net from "node:net";
import tls from "node:tls";
import postgres from "postgres";

const url = new URL(process.env.DATABASE_URL);
const ms = (start) => Math.round(performance.now() - start);
const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

async function decompose() {
  const rows = [];
  for (let i = 0; i < 4; i++) {
    const t0 = performance.now();
    const socket = await new Promise((resolve, reject) => {
      const s = net.connect({ host: url.hostname, port: Number(url.port || 5432) }, () => resolve(s));
      s.once("error", reject);
    });
    const tcp = ms(t0);
    // Postgres SSLRequest, then upgrade to TLS: this is what a new client connection pays.
    const t1 = performance.now();
    socket.write(Buffer.from([0, 0, 0, 8, 4, 210, 22, 47]));
    await new Promise((resolve) => socket.once("data", resolve));
    const sslReply = ms(t1);
    const t2 = performance.now();
    await new Promise((resolve, reject) => {
      const secure = tls.connect({ socket, servername: url.hostname }, () => resolve(secure));
      secure.once("error", reject);
    }).then((secure) => secure.destroy());
    rows.push({ tcp, sslReply, tlsHandshake: ms(t2) });
  }
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const cold = [];
  const warm = [];
  for (let i = 0; i < 3; i++) {
    const pool = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
    const t = performance.now();
    await pool`select 1`;
    cold.push(ms(t));
    const w = performance.now();
    await pool`select 1`;
    warm.push(ms(w));
    await pool.end({ timeout: 2 });
  }
  await sql.end({ timeout: 2 });
  console.log(JSON.stringify({ handshakeParts: rows, firstQueryOnNewPool: cold, secondQuerySamePool: warm }, null, 2));
}

async function idle(timeout, gaps, lifetime) {
  const pool = postgres(process.env.DATABASE_URL, {
    max: 4,
    prepare: false,
    idle_timeout: timeout,
    ...(lifetime ? { max_lifetime: lifetime } : {}),
  });
  const results = [];
  const run = async (label) => {
    const t = performance.now();
    try {
      await pool`select 1`;
      results.push({ label, ms: ms(t), ok: true });
    } catch (error) {
      results.push({ label, ms: ms(t), ok: false, error: String(error?.code ?? error?.message).slice(0, 80) });
    }
  };
  await run("first (new pool)");
  await run("immediately after");
  for (const gap of gaps) {
    await wait(gap);
    await run(`after ${gap}s idle`);
    await run("immediately after");
  }
  await pool.end({ timeout: 2 });
  console.log(JSON.stringify({ idle_timeout: timeout, max_lifetime: lifetime ?? "default", results }, null, 2));
}

const [mode, a, b, c] = process.argv.slice(2);
if (mode === "decompose") await decompose();
else if (mode === "idle") await idle(Number(a), b.split(",").map(Number), c ? Number(c) : undefined);
else console.error("modes: decompose | idle <idle_timeout> <gaps> [max_lifetime]");
