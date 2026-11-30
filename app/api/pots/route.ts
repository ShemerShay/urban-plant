import { NextRequest, NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/adminAuth";
import { PotInventoryChangeError, setPotCentralQuantity } from "@/lib/potInventoryStorage";
import { PotWriteError, createPot, getPotById, parsePotQuantity, potWriteHttp, readPots } from "@/lib/potStorage";

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function GET(request: NextRequest) {
  if (!isAdminRequest(request)) return unauthorized();
  const pots = await readPots();
  return NextResponse.json({ pots });
}

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request)) return unauthorized();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const record = body as Record<string, unknown>;
  try {
    const pot = await createPot({
      name: record.name,
      nameHe: record.nameHe ?? record.name_he,
      image: record.image,
      ...(record.supplierPrice !== undefined || record.supplier_price !== undefined
        ? { supplierPrice: record.supplierPrice ?? record.supplier_price }
        : {}),
      ...(record.diameterCm !== undefined || record.diameter_cm !== undefined
        ? { diameterCm: record.diameterCm ?? record.diameter_cm }
        : {}),
    });
    if (record.quantity !== undefined) {
      await setPotCentralQuantity({
        potId: pot.id,
        quantity: parsePotQuantity(record.quantity),
      });
    }
    const saved = (await getPotById(pot.id)) ?? pot;
    return NextResponse.json({ pot: saved }, { status: 201 });
  } catch (error) {
    if (error instanceof PotWriteError) {
      const mapped = potWriteHttp(error);
      return NextResponse.json({ error: mapped.error }, { status: mapped.status });
    }
    if (error instanceof PotInventoryChangeError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : "Could not create pot";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
