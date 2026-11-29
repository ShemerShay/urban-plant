/**
 * General catalog shop QR: production URL, independent of POS, and scannable payload.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import QRCode from "react-qr-code";

import { publicCatalogShopUrl } from "../lib/routes";

const PRODUCTION = "https://urban-plant-beherha.netlify.app/shop";

function urlFor(origin: string | undefined): string {
  if (origin === undefined) delete process.env.APP_ORIGIN;
  else process.env.APP_ORIGIN = origin;
  return publicCatalogShopUrl();
}

assert.equal(urlFor(undefined), PRODUCTION);
assert.equal(urlFor(""), PRODUCTION);
assert.equal(urlFor("http://localhost:3000"), PRODUCTION);
assert.equal(urlFor("https://staging.example.com"), "https://staging.example.com/shop");
assert.equal(urlFor(undefined), PRODUCTION);

const shopUrl = publicCatalogShopUrl();
const svg = renderToStaticMarkup(
  createElement(QRCode, { value: shopUrl, size: 256, fgColor: "#000000", bgColor: "#ffffff" }),
);
assert.match(svg, /<svg/);
assert.doesNotMatch(svg, /localhost/);
assert.doesNotMatch(svg, /\/pos\//);

const decoded = decodeSvgQr(svg);
assert.equal(decoded, PRODUCTION);

console.log("verify-catalog-shop-qr: ok", decoded);

/** Rasterize the react-qr-code foreground path and read it with jsQR. */
function decodeSvgQr(svg: string): string {
  const fg = svg.match(/fill="#000000"[^>]*d="([^"]+)"/)?.[1]
    ?? svg.match(/d="([^"]+)"[^>]*fill="#000000"/)?.[1];
  assert.ok(fg, "QR foreground path missing");
  const cells = [...fg.matchAll(/M\s+(\d+)\s+(\d+)\s+l\s+1\s+0/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
  assert.ok(cells.length > 0, "no QR modules");
  const n = Math.max(...cells.flat()) + 1;
  const scale = 8;
  const quiet = 4;
  const dim = (n + quiet * 2) * scale;
  const data = new Uint8ClampedArray(dim * dim * 4);
  data.fill(255);
  const on = new Set(cells.map(([x, y]) => `${x},${y}`));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!on.has(`${x},${y}`)) continue;
      for (let py = 0; py < scale; py++) {
        for (let px = 0; px < scale; px++) {
          const ix = ((y + quiet) * scale + py) * dim + ((x + quiet) * scale + px);
          data[ix * 4] = 0;
          data[ix * 4 + 1] = 0;
          data[ix * 4 + 2] = 0;
          data[ix * 4 + 3] = 255;
        }
      }
    }
  }
  const require = createRequire(import.meta.url);
  const jsQR = require("jsqr") as (
    data: Uint8ClampedArray,
    width: number,
    height: number,
  ) => { data: string } | null;
  const result = jsQR(data, dim, dim);
  assert.ok(result, "QR did not decode");
  return result.data;
}
