#!/usr/bin/env node
// Convert raw DwaPrices category counts from meds.csv into the app's
// specialty tiles using the exact same mapper as the worker's
// /api/web/categories endpoint (cloudflare-worker/src/category_mapper.js).
//
// Reads {"category_counts": {"<dwa category>": <count>, ...}} on stdin and
// prints the specialties array JSON on stdout. Invoked by
// scripts/build_web_static_data.py so the public home page never needs a
// worker/D1 request for categories.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const mapperPath = path.join(here, "..", "cloudflare-worker", "src", "category_mapper.js");

// cloudflare-worker/package.json has no "type": "module", so a direct import
// of the .js mapper fails on older Node (CI runs Node 20). Load it through a
// data: URL instead; the mapper file is self-contained ESM.
const source = fs.readFileSync(mapperPath, "utf8");
const mapper = await import(
  "data:text/javascript;base64," + Buffer.from(source, "utf8").toString("base64")
);
const { SPECIALTY_BY_ID, mapCategoryToSpecialty } = mapper;

const input = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
const counts =
  input.category_counts && typeof input.category_counts === "object"
    ? input.category_counts
    : {};

const totals = {};
for (const [category, count] of Object.entries(counts)) {
  const id = mapCategoryToSpecialty(category || "");
  totals[id] = (totals[id] || 0) + (Number(count) || 0);
}

const categories = Object.entries(totals)
  .filter(([id]) => id !== "general" && SPECIALTY_BY_ID[id])
  .map(([id, count]) => ({ ...SPECIALTY_BY_ID[id], count }))
  .sort((a, b) => b.count - a.count);

process.stdout.write(JSON.stringify(categories));
