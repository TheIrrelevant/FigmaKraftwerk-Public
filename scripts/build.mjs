/**
 * @file Build script for the Kraftwerk Figma plugin bridge.
 * @description Bundles plugin code and copies the UI into dist for Figma import.
 * @last-updated 2026-04-11
 * @last-model codex-gpt-5
 */

import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const srcDir = path.join(rootDir, "src");
const distDir = path.join(rootDir, "dist");
const watchMode = process.argv.includes("--watch");

async function copyUi() {
  const uiSource = await readFile(path.join(srcDir, "ui.html"), "utf8");
  await writeFile(path.join(distDir, "ui.html"), uiSource, "utf8");
}

async function copyAssets() {
  const assetsDir = path.join(srcDir, "assets");
  await cp(assetsDir, path.join(distDir, "assets"), {
    recursive: true,
    force: true,
  });
}

async function build() {
  await mkdir(distDir, { recursive: true });

  const pluginCtx = await esbuild.context({
    entryPoints: [path.join(srcDir, "code.ts")],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2018",
    outfile: path.join(distDir, "code.js"),
    logLevel: "info"
  });

  const serverCtx = await esbuild.context({
    entryPoints: [path.join(srcDir, "server.ts")],
    bundle: true,
    format: "cjs",
    platform: "node",
    target: "node18",
    outfile: path.join(distDir, "server.cjs"),
    logLevel: "info",
  });

  await pluginCtx.rebuild();
  await serverCtx.rebuild();
  await copyUi();
  await copyAssets();

  if (watchMode) {
    await pluginCtx.watch();
    await serverCtx.watch();
    console.log("Watching plugin source files...");
    return;
  }

  await pluginCtx.dispose();
  await serverCtx.dispose();
}

build().catch((error) => {
  console.error(error);
  process.exit(1);
});
