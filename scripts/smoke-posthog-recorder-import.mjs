/**
 * Local smoke test: importing posthog-recorder registers session replay
 * extensions synchronously (no CDN fetch). Does not init PostHog or send events.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const recorderPath = require.resolve("posthog-js/dist/posthog-recorder.js");

Object.defineProperty(globalThis, "window", {
  value: globalThis,
  configurable: true,
});
Object.defineProperty(globalThis, "document", {
  value: {
    createElement() {
      return { style: {}, setAttribute() {}, appendChild() {} };
    },
    documentElement: { style: {} },
    location: { hostname: "localhost", protocol: "http:", href: "http://localhost/" },
    addEventListener() {},
    body: null,
    cookie: "",
  },
  configurable: true,
});
Object.defineProperty(globalThis, "navigator", {
  value: { userAgent: "node-smoke-test" },
  configurable: true,
});
Object.defineProperty(globalThis, "location", {
  value: { hostname: "localhost", protocol: "http:", href: "http://localhost/" },
  configurable: true,
});

const started = performance.now();
await import(pathToFileURL(recorderPath).href);
const elapsedMs = performance.now() - started;

const ext = globalThis.__PosthogExtensions__;
const ok =
  !!ext &&
  typeof ext.initSessionRecording === "function" &&
  !!ext.rrweb &&
  typeof ext.rrweb.record === "function";

if (!ok) {
  console.error("FAIL: recorder did not register extensions", {
    keys: ext && Object.keys(ext),
  });
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      ok: true,
      importElapsedMs: Number(elapsedMs.toFixed(2)),
      extensionKeys: Object.keys(ext),
      hasInitSessionRecording: true,
      hasRrwebRecord: true,
      recorderPath,
    },
    null,
    2,
  ),
);
