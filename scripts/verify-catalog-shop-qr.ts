/**
 * General catalog shop QR on /admin/inventory-types: exact public URL and scannable payload.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import QRCode from "react-qr-code";

const EXPECTED = "http://cleaf.co.il/";

const inventoryPage = readFileSync("app/admin/inventory-types/page.tsx", "utf8");
assert.match(
  inventoryPage,
  /CATALOG_SHOP_QR_URL\s*=\s*"http:\/\/cleaf\.co\.il\/"/,
);
assert.match(inventoryPage, /shopUrl=\{CATALOG_SHOP_QR_URL\}/);
assert.doesNotMatch(inventoryPage, /publicCatalogShopUrl/);

const qrComponent = readFileSync("components/admin/AdminCatalogShopQr.tsx", "utf8");
assert.match(qrComponent, /value=\{shopUrl\}/);
assert.match(qrComponent, /navigator\.clipboard\.writeText\(shopUrl\)/);
assert.match(qrComponent, /querySelector\("svg"\)/);

const svg = renderToStaticMarkup(
  createElement(QRCode, {
    value: EXPECTED,
    size: 256,
    fgColor: "#000000",
    bgColor: "#ffffff",
  }),
);
assert.match(svg, /<svg/);
assert.doesNotMatch(svg, /localhost/);
assert.doesNotMatch(svg, /\/pos\//);

const decoded = decodeSvgQr(svg);
assert.equal(decoded, EXPECTED);

console.log("verify-catalog-shop-qr: ok", decoded);

/** Rasterize the react-qr-code foreground path and read it with jsQR. */
function decodeSvgQr(svgMarkup: string): string {
  const fg =
    svgMarkup.match(/fill="#000000"[^>]*d="([^"]+)"/)?.[1] ??
    svgMarkup.match(/d="([^"]+)"[^>]*fill="#000000"/)?.[1];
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
