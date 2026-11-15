// Type surface for src/i18n/index.js (plain JS on purpose — same layout as
// zombie-attack's canonical i18n module). This file only exists so `tsc` (the
// dev build's typecheck) resolves the import from src/main.ts and the one
// generated-module hook in src/view/overlayGen.ts; the runtime never sees it.

export function detectLocale(tags?: readonly (string | undefined)[]): "zh" | "en";
export function resolveInitialLocale(): "zh" | "en";
export function getLocale(): "zh" | "en";
export function t(key: string, params?: Record<string, unknown>): string;
/** Localize a zh template ("升级 Lv.{1}", 15) for canvas-baked text. */
export function tr(zh: string, ...subs: unknown[]): string;
export function setLocale(code: "zh" | "en", opts?: { persist?: boolean }): boolean;
export function onLocaleChange(fn: (code: "zh" | "en") => void): () => boolean;
export function applyDocumentLang(): void;
export function initLocale(override?: "zh" | "en"): "zh" | "en";
export function installDomI18n(): void;
