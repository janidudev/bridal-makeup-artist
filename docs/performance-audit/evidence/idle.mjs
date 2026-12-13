const base = process.argv[2];
const t = async (p) => { const s = performance.now(); const r = await fetch(base + p); await r.arrayBuffer(); return Math.round(performance.now() - s); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const route of ["/api/studio", "/about"]) {
  for (let round = 0; round < 2; round++) {
    const warm = []; for (let i = 0; i < 6; i++) warm.push(await t(route));
    await wait(25000);
    const afterIdle = await t(route);
    const next = await t(route);
    console.log(route, "round", round, "warm", warm.join("/"), "| after 25s idle", afterIdle, "| next", next);
  }
}
