#!/usr/bin/env node
/**
 * Pre-render every public page into a compact static gzip archive.
 *
 * Why: Cloudflare Pages Functions on the Free plan only get 10 ms CPU and
 * 128 MB per request, while Next.js SSR needs 4-10x that. Crawlers asking for
 * cold URLs therefore hit platform Error 1102 (503). We run the real Next.js
 * production server locally during the deploy build (with a tiny local server
 * for web/public snapshots, so every render is zero D1 / zero worker API),
 * capture each public page's HTML, gzip it, and pack the gzip members into
 * ~128 KB .bin chunks plus small JSON index shards. The Pages Function
 * (web/worker/prerender.js) serves them with only a slice + cache lookup.
 *
 * The archive lives in the Pages static deployment (so it is limited to
 * <20,000 files on the Free plan): ~3k chunks + ~130 small index files.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const gzipAsync = promisify(zlib.gzip);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WEB_DIR = path.join(ROOT, "web");
const PUBLIC_DIR = path.join(WEB_DIR, "public");
const OUT_DIR =
  process.env.PRERENDER_OUT ||
  path.join(WEB_DIR, ".vercel", "output", "static", "prerender");
const STATIC_PORT = Number(process.env.PRERENDER_STATIC_PORT || 3999);
const NEXT_WORKERS = Math.max(
  1,
  Math.min(
    Number(process.env.PRERENDER_WORKERS) || Math.min(4, os.cpus().length || 2),
    8,
  ),
);
const FIRST_PORT = 3460;
const CHUNK_TARGET = 128 * 1024;
const DRY_RUN = process.env.PRERENDER_DRY_RUN === "1";
const LIMIT = Number(process.env.PRERENDER_LIMIT || 0);
const ONLY = (process.env.PRERENDER_ONLY || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function listingHref(base, { category = "", page = 1 } = {}) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

function buildRoutes() {
  const seen = new Set();
  const routes = [];
  const counts = {};
  const add = (route, group) => {
    if (!route || seen.has(route)) return;
    seen.add(route);
    routes.push(route);
    counts[group] = (counts[group] || 0) + 1;
  };

  for (const route of [
    "/",
    "/about",
    "/contact",
    "/privacy",
    "/terms",
    "/disclaimer",
    "/editorial-policy",
    "/calculator",
    "/interactions",
    "/favorites",
    "/history",
    "/profile",
    "/search",
    "/drugs",
    "/blog",
    "/blog/archive",
    "/faq",
    "/faq/archive",
  ]) {
    add(route, "static");
  }

  // A-Z directory: letter page 1 + paginated pages, same math as the route
  // and scripts/generate_web_sitemap.py (48 cards per page).
  const dirIndex = readJson(path.join(PUBLIC_DIR, "data", "dir", "index.json"));
  for (const item of dirIndex.letters || []) {
    const key = String(item.key || "");
    const count = Number(item.count) || 0;
    if (!key || count <= 0) continue;
    add(`/drugs/${key}`, "directory");
    const pages = Math.max(1, Math.ceil(count / 48));
    for (let page = 2; page <= pages; page += 1) {
      add(`/drugs/${key}/${page}`, "directory");
    }
  }

  // Blog: base + pagination + category listings + articles.
  const blog = readJson(path.join(PUBLIC_DIR, "content", "blog", "articles.json"));
  const blogArticles = Array.isArray(blog.articles) ? blog.articles : [];
  const blogLimit = 12;
  const blogTotalPages = Math.max(1, Math.ceil(blogArticles.length / blogLimit));
  for (let page = 2; page <= blogTotalPages; page += 1) {
    add(listingHref("/blog", { page }), "blog-list");
  }
  for (const cat of blog.categories || []) {
    const name = String(cat.name || "");
    if (!name) continue;
    const count = blogArticles.filter((a) => a.category === name).length;
    if (!count) continue;
    const pages = Math.max(1, Math.ceil(count / blogLimit));
    add(listingHref("/blog", { category: name }), "blog-list");
    for (let page = 2; page <= pages; page += 1) {
      add(listingHref("/blog", { category: name, page }), "blog-list");
    }
  }
  for (const article of blogArticles) {
    if (article && article.slug) add(`/blog/${article.slug}`, "blog-article");
  }

  // FAQ: base + pagination + category listings + answers.
  const faq = readJson(path.join(PUBLIC_DIR, "content", "faq", "faqs.json"));
  const faqItems = Array.isArray(faq.faqs) ? faq.faqs : [];
  const faqLimit = 20;
  const faqTotalPages = Math.max(1, Math.ceil(faqItems.length / faqLimit));
  for (let page = 2; page <= faqTotalPages; page += 1) {
    add(listingHref("/faq", { page }), "faq-list");
  }
  for (const cat of faq.categories || []) {
    const name = String(cat.name || "");
    if (!name) continue;
    const count = faqItems.filter((f) => f.category === name).length;
    if (!count) continue;
    const pages = Math.max(1, Math.ceil(count / faqLimit));
    add(listingHref("/faq", { category: name }), "faq-list");
    for (let page = 2; page <= pages; page += 1) {
      add(listingHref("/faq", { category: name, page }), "faq-list");
    }
  }
  for (const item of faqItems) {
    const id = item && (item.faq_id || item.slug);
    if (id) add(`/faq/${id}`, "faq-article");
  }

  // Drugs: every visible id in the static bucket snapshots.
  const drugIds = [];
  const drugDir = path.join(PUBLIC_DIR, "data", "drugs");
  for (const name of fs.readdirSync(drugDir)) {
    if (!/^\d+\.json$/.test(name)) continue;
    const bucket = readJson(path.join(drugDir, name));
    for (const id of Object.keys(bucket.drugs || {})) {
      if (/^\d+$/.test(id)) drugIds.push(id);
    }
  }
  drugIds.sort((a, b) => Number(a) - Number(b));
  for (const id of drugIds) add(`/drug/${id}`, "drug");

  // Make sure every URL in the generated sitemap is covered, even if a future
  // data source adds a route we did not enumerate above.
  let sitemapAdded = 0;
  try {
    const sitemap = fs.readFileSync(path.join(PUBLIC_DIR, "sitemap.xml"), "utf8");
    for (const match of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      let parsed;
      try {
        parsed = new URL(match[1]);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(parsed.protocol)) continue;
      const route = `${parsed.pathname}${parsed.search}`;
      if (!seen.has(route)) {
        add(route, "sitemap-extra");
        sitemapAdded += 1;
      }
    }
  } catch (error) {
    console.warn(`[prerender] sitemap check skipped: ${error.message}`);
  }

  if (sitemapAdded) {
    console.log(`[prerender] added ${sitemapAdded} route(s) found only in sitemap`);
  }
  return { routes, counts };
}

// Must stay identical to listingKey() in web/worker/prerender.js so runtime
// URLs resolve to the entry generated here regardless of query param order.
function listingKey(url, base) {
  const params = url.searchParams;
  const q = String(params.get("q") || "").trim();
  if (q) return null;
  const category = String(params.get("category") || "").trim();
  const rawPage = parseInt(params.get("page") || "1", 10);
  const page = Number.isFinite(rawPage) && rawPage > 1 ? rawPage : 1;
  if (!category && page === 1) return base;
  const normalized = new URLSearchParams();
  if (category) normalized.set("category", category);
  if (page > 1) normalized.set("page", String(page));
  return `${base}?${normalized.toString()}`;
}

function routeKey(route) {
  const url = new URL(route, "https://prerender.internal");
  const pathname = url.pathname;
  const drugMatch = /^\/drug\/(\d+)$/.exec(pathname);
  if (drugMatch) {
    return {
      shard: `drug-${String(Number(drugMatch[1]) % 128).padStart(3, "0")}`,
      key: pathname,
    };
  }
  if (pathname === "/blog") {
    return { shard: "blog", key: listingKey(url, "/blog") || pathname + url.search };
  }
  if (pathname.startsWith("/blog/")) return { shard: "blog", key: pathname };
  if (pathname === "/faq") {
    return { shard: "faq", key: listingKey(url, "/faq") || pathname + url.search };
  }
  if (pathname.startsWith("/faq/")) return { shard: "faq", key: pathname };
  if (pathname === "/drugs" || pathname.startsWith("/drugs/")) {
    return { shard: "dir", key: pathname };
  }
  return { shard: "pages", key: pathname };
}

/** Tiny in-memory JSON server for web/public/data + web/public/content. */
function loadStaticFiles() {
  const files = new Map();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith(".json")) {
        const rel = "/" + path.relative(PUBLIC_DIR, full).split(path.sep).join("/");
        files.set(rel, fs.readFileSync(full));
      }
    }
  };
  for (const sub of ["data", "content"]) {
    const dir = path.join(PUBLIC_DIR, sub);
    if (fs.existsSync(dir)) walk(dir);
  }
  return files;
}

function startStaticServer(files) {
  const server = http.createServer((req, res) => {
    try {
      server.requestCount += 1;
      const url = new URL(req.url || "/", `http://127.0.0.1:${STATIC_PORT}`);
      const pathname = decodeURIComponent(url.pathname);
      server.requestedPaths.add(pathname);
      const body = files.get(pathname);
      if (!body) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("not found");
        return;
      }
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": body.length,
        "Cache-Control": "no-store",
      });
      if (req.method === "HEAD") res.end();
      else res.end(body);
    } catch {
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.end("error");
    }
  });
  server.requestCount = 0;
  server.requestedPaths = new Set();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(STATIC_PORT, "127.0.0.1", () => resolve(server));
  });
}

function startNextServer(port, env) {
  const child = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      cwd: WEB_DIR,
      env: {
        ...process.env,
        ...env,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        PRERENDER_PUBLIC_ORIGIN: `http://127.0.0.1:${STATIC_PORT}`,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const state = { child, port, logs: [] };
  let stdoutBuffer = "";
  const onData = (chunk, stream) => {
    stdoutBuffer += chunk.toString("utf8");
    const lines = stdoutBuffer.split(/\r?\n/);
    stdoutBuffer = lines.pop() || "";
    for (const line of lines) {
      if (!line.trim()) continue;
      state.logs.push(`${stream}: ${line}`);
      if (state.logs.length > 60) state.logs.shift();
    }
  };
  child.stdout.on("data", (chunk) => onData(chunk, "out"));
  child.stderr.on("data", (chunk) => onData(chunk, "err"));
  state.exited = new Promise((resolve) => child.once("exit", resolve));
  return state;
}

async function waitForServer(state, staticServer, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (state.child.exitCode !== null) {
      throw new Error(
        `Next server on port ${state.port} exited early (${state.child.exitCode}):\n${state.logs.join("\n")}`,
      );
    }
    // Prove this process reads snapshots from our local static server instead
    // of falling back to the remote worker API (which is slow/flaky in CI).
    const requestsBefore = staticServer.requestCount;
    let fatal = null;
    try {
      const res = await fetch(`http://127.0.0.1:${state.port}/`, {
        headers: {
          "User-Agent": "MediSwitchPrerender/1.0",
          "Accept-Encoding": "identity",
        },
        signal: AbortSignal.timeout(60000),
      });
      if (res.status === 200) {
        const text = await res.text();
        if (text.includes("<html")) {
          if (staticServer.requestCount <= requestsBefore) {
            fatal = new Error(
              `port ${state.port}: local static data origin was NOT used (page rendered via remote API?):\n${state.logs.join("\n")}`,
            );
          } else {
            return;
          }
        } else {
          await res.arrayBuffer().catch(() => {});
        }
      } else {
        await res.arrayBuffer().catch(() => {});
      }
    } catch (error) {
      if (fatal) throw fatal;
    }
    if (fatal) throw fatal;
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(
    `Next server on port ${state.port} not ready after ${timeoutMs}ms:\n${state.logs.join("\n")}`,
  );
}

async function fetchRoute(base, route, attempt = 0) {
  let res;
  try {
    res = await fetch(`${base}${route}`, {
      headers: {
        "User-Agent": "MediSwitchPrerender/1.0",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Encoding": "identity",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(60000),
    });
  } catch (error) {
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      return fetchRoute(base, route, attempt + 1);
    }
    throw new Error(`${route}: fetch failed: ${error.message}`);
  }
  const body = Buffer.from(await res.arrayBuffer());
  const contentType = res.headers.get("content-type") || "";
  if (res.status !== 200) {
    throw new Error(
      `${route}: HTTP ${res.status} (location=${res.headers.get("location") || "-"}) ${body
        .toString("utf8")
        .slice(0, 200)
        .replace(/\s+/g, " ")}`,
    );
  }
  if (!contentType.includes("text/html")) {
    throw new Error(`${route}: unexpected content-type ${contentType}`);
  }
  const text = body.toString("utf8");
  if (body.length < 500 || !text.includes("<html") || !text.includes("</html>")) {
    throw new Error(`${route}: suspicious HTML response (${body.length} bytes)`);
  }
  return body;
}

async function main() {
  const { routes: allRoutes, counts } = buildRoutes();
  let routes = allRoutes;
  if (ONLY.length) routes = ONLY;
  if (LIMIT > 0) routes = routes.slice(0, LIMIT);

  console.log(
    `[prerender] routes=${routes.length} (all=${allRoutes.length}) groups=${JSON.stringify(
      counts,
    )} workers=${NEXT_WORKERS}`,
  );
  if (DRY_RUN) {
    const shards = new Map();
    for (const route of routes) {
      const t = routeKey(route);
      shards.set(t.shard, (shards.get(t.shard) || 0) + 1);
    }
    console.log(
      `[prerender] DRY RUN: shards=${shards.size} sample=${routes
        .slice(0, 3)
        .concat(routes.slice(-2))
        .join(" | ")}`,
    );
    return;
  }

  let staticServer = null;
  const servers = [];
  const cleanup = () => {
    for (const s of servers) {
      try {
        if (s.child.exitCode === null) s.child.kill("SIGTERM");
      } catch {}
    }
    if (staticServer) {
      try {
        staticServer.close();
        staticServer.closeAllConnections?.();
      } catch {}
    }
  };
  process.once("SIGINT", () => {
    cleanup();
    process.exit(130);
  });
  process.once("SIGTERM", () => {
    cleanup();
    process.exit(143);
  });

  const startedAt = Date.now();
  try {
    const files = loadStaticFiles();
    console.log(`[prerender] local static files=${files.size}`);
    staticServer = await startStaticServer(files);

    const ports = [];
    for (let i = 0; i < NEXT_WORKERS; i += 1) ports.push(FIRST_PORT + i);
    for (const port of ports) {
      const state = startNextServer(port, process.env);
      servers.push(state);
    }
    for (const server of servers) {
      await waitForServer(server, staticServer, 120000);
    }
    console.log(
      `[prerender] ${servers.length} Next servers ready on ports ${ports.join(", ")} (${(
        (Date.now() - startedAt) /
        1000
      ).toFixed(1)}s, static reads=${staticServer.requestCount})`,
    );

    fs.rmSync(OUT_DIR, { recursive: true, force: true });
    const chunksDir = path.join(OUT_DIR, "chunks");
    const indexDir = path.join(OUT_DIR, "index");
    fs.mkdirSync(chunksDir, { recursive: true });
    fs.mkdirSync(indexDir, { recursive: true });

    const shardEntries = new Map();
    let openChunkId = null;
    let openBuffers = [];
    let openSize = 0;
    let nextChunkId = 0;
    let totalPacked = 0;
    let totalGzipBytes = 0;
    let totalHtmlBytes = 0;

    const flushChunk = () => {
      if (!openChunkId) return;
      const data = Buffer.concat(openBuffers, openSize);
      fs.writeFileSync(path.join(chunksDir, `${openChunkId}.bin`), data);
      openChunkId = null;
      openBuffers = [];
      openSize = 0;
    };

    const addPage = (route, gz, htmlBytes) => {
      const target = routeKey(route);
      if (openChunkId && openSize + gz.length > CHUNK_TARGET) flushChunk();
      if (!openChunkId) {
        openChunkId = String(nextChunkId).padStart(5, "0");
        nextChunkId += 1;
      }
      let shard = shardEntries.get(target.shard);
      if (!shard) {
        shard = {};
        shardEntries.set(target.shard, shard);
      }
      if (Object.prototype.hasOwnProperty.call(shard, target.key)) {
        throw new Error(`duplicate archive key ${target.shard} :: ${target.key}`);
      }
      shard[target.key] = [openChunkId, openSize, gz.length];
      openBuffers.push(gz);
      openSize += gz.length;
      totalPacked += 1;
      totalGzipBytes += gz.length;
      totalHtmlBytes += htmlBytes;
    };

    const progressEvery = Math.max(100, Math.min(1000, Math.floor(routes.length / 10) || 100));
    let nextProgress = progressEvery;
    const progressStarted = Date.now();
    const maybeProgress = () => {
      if (totalPacked >= nextProgress) {
        const elapsed = (Date.now() - progressStarted) / 1000;
        console.log(
          `[prerender] ${totalPacked}/${routes.length} (${(totalPacked / Math.max(0.1, elapsed)).toFixed(
            1,
          )}/s, chunks=${nextChunkId}, gz=${(totalGzipBytes / 1048576).toFixed(1)}MB)`,
        );
        nextProgress += progressEvery;
      }
    };

    let nextRouteIndex = 0;
    let abort = false;
    const worker = async (server) => {
      const base = `http://127.0.0.1:${server.port}`;
      for (;;) {
        if (abort) return;
        const index = nextRouteIndex;
        nextRouteIndex += 1;
        if (index >= routes.length) return;
        const route = routes[index];
        try {
          const html = await fetchRoute(base, route);
          const gz = await gzipAsync(html, { level: 6 });
          addPage(route, gz, html.length);
          maybeProgress();
        } catch (error) {
          abort = true;
          throw error;
        }
      }
    };

    const results = await Promise.allSettled(servers.map((s) => worker(s)));
    const failures = results.filter((r) => r.status === "rejected");
    if (failures.length) {
      const messages = failures.map((r) => r.reason && r.reason.message).join("\n");
      throw new Error(`${failures.length} prerender worker(s) failed:\n${messages}`);
    }
    flushChunk();

    for (const [shard, entries] of shardEntries) {
      fs.writeFileSync(
        path.join(indexDir, `${shard}.json`),
        JSON.stringify(entries),
      );
    }
    const manifest = {
      generated_at: new Date().toISOString(),
      total_pages: totalPacked,
      chunk_count: nextChunkId,
      chunk_target_bytes: CHUNK_TARGET,
      index_shards: shardEntries.size,
      gzip_bytes: totalGzipBytes,
      html_bytes: totalHtmlBytes,
    };
    fs.writeFileSync(
      path.join(OUT_DIR, "manifest.json"),
      JSON.stringify(manifest, null, 2),
    );

    const elapsed = (Date.now() - startedAt) / 1000;
    console.log(
      `[prerender] done pages=${totalPacked} chunks=${nextChunkId} shards=${shardEntries.size} ` +
        `html=${(totalHtmlBytes / 1048576).toFixed(1)}MB gz=${(totalGzipBytes / 1048576).toFixed(
          1,
        )}MB elapsed=${elapsed.toFixed(1)}s`,
    );
  } finally {
    cleanup();
    for (const s of servers) {
      await Promise.race([
        s.exited,
        new Promise((r) => setTimeout(r, 3000)),
      ]);
      if (s.child.exitCode === null) {
        try {
          s.child.kill("SIGKILL");
        } catch {}
      }
    }
  }
}

main().catch((error) => {
  console.error(`[prerender] FAILED: ${error && error.stack ? error.stack : error}`);
  process.exit(1);
});
