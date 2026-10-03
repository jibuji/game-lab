/**
 * Vision bridge.
 *
 * The agent models driving this project are text-only, so they cannot look at a
 * screenshot themselves. This module sends the screenshot to a vision-capable
 * model and returns its analysis, which lets a critic sub-agent judge how the
 * game actually *looks* instead of trusting the builder's description.
 *
 * CLI:  node tools/vlm.mjs --prompt "..." img1.png [img2.png ...]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { userEnv } from "./dshenv.mjs";

/** Resolve the gateway that actually serves vision models on this machine. */
function endpoints() {
  const list = [];
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".bailian", "config.json"), "utf8"));
    if (cfg.base_url && cfg.api_key) {
      list.push({ base: `${cfg.base_url}/compatible-mode/v1`, key: cfg.api_key, label: "bailian-workspace" });
    }
  } catch {}
  const bk = userEnv("BAILIAN_PLAN_API_KEY");
  if (bk) list.push({ base: "https://dashscope.aliyuncs.com/compatible-mode/v1", key: bk, label: "dashscope" });
  const dk = userEnv("DASHSCOPE_API_KEY");
  if (dk) list.push({ base: "https://dashscope.aliyuncs.com/compatible-mode/v1", key: dk, label: "dashscope" });
  return list;
}

const DEFAULT_MODEL = process.env.ZOO_VLM_MODEL || "qwen3-vl-plus";

function dataUrl(file) {
  const buf = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  const mime = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".webp" ? "image/webp" : "image/png";
  return `data:${mime};base64,${buf.toString("base64")}`;
}

/**
 * @param {string[]} images absolute or relative image paths
 * @param {string} prompt
 * @param {{model?: string, maxTokens?: number, temperature?: number, system?: string}} opts
 * @returns {Promise<{text: string, model: string}>}
 */
export async function askVlm(images, prompt, opts = {}) {
  const model = opts.model || DEFAULT_MODEL;
  const maxTokens = opts.maxTokens ?? 3000;
  const content = [{ type: "text", text: prompt }];
  for (const img of images) {
    content.push({ type: "image_url", image_url: { url: dataUrl(img) } });
  }
  const messages = [];
  if (opts.system) messages.push({ role: "system", content: opts.system });
  messages.push({ role: "user", content });

  let lastErr = null;
  for (const ep of endpoints()) {
    const key = ep.key;
    if (!key) continue;
    try {
      const res = await fetch(`${ep.base}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: opts.temperature ?? 0.3,
        }),
      });
      if (!res.ok) {
        lastErr = new Error(`${ep.label} -> HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
        continue;
      }
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (!text) {
        lastErr = new Error(`empty content: ${JSON.stringify(data).slice(0, 300)}`);
        continue;
      }
      return { text, model };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`vision bridge failed: ${lastErr?.message || "no API key available"}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
  const argv = process.argv.slice(2);
  let prompt = "";
  const images = [];
  let promptFile = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--prompt") prompt = argv[++i];
    else if (argv[i] === "--prompt-file") promptFile = argv[++i];
    else if (argv[i] === "--model") process.env.ZOO_VLM_MODEL = argv[++i];
    else images.push(argv[i]);
  }
  if (promptFile) prompt = fs.readFileSync(promptFile, "utf8");
  if (!prompt || !images.length) {
    console.error('usage: node tools/vlm.mjs --prompt "..." [--model m] img.png [img2.png ...]');
    process.exit(1);
  }
  try {
    const { text, model } = await askVlm(images.map((p) => path.resolve(p)), prompt, {
      model: process.env.ZOO_VLM_MODEL,
    });
    console.log(text);
    console.error(`\n[vision bridge: ${model}]`);
  } catch (e) {
    console.error("VLM_ERROR:", e.message);
    process.exit(2);
  }
}
