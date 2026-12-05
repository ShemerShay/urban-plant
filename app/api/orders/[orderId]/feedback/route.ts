/**
 * Public post-purchase feedback for a verified paid order.
 * Optional name/phone accepted only for POS pickup orders missing both on the order.
 */

import { NextRequest, NextResponse } from "next/server";

import { isValidOrderIdUuid } from "@/lib/cardcomPaymentStatus";
import { insertOrderFeedback } from "@/lib/orderFeedbackStorage";
import { getOrderById } from "@/lib/ordersStorage";
import { isVerifiedPaidOrderStatus } from "@/lib/status";

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function orderNeedsOptionalContact(order: {
  channel?: "partner" | "catalog";
  fulfillmentMethod: string;
  fullName: string;
  phone: string;
}): boolean {
  if (order.channel === "catalog") return false;
  if (order.fulfillmentMethod !== "pickup") return false;
  return !order.fullName.trim() && !order.phone.trim();
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  const { orderId: rawOrderId } = await context.params;
  const orderId = rawOrderId?.trim() ?? "";
  if (!orderId || !isValidOrderIdUuid(orderId)) {
    return NextResponse.json({ error: "invalid_order" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const feedbackText = cleanString(record.feedbackText);
  if (!feedbackText) {
    return NextResponse.json({ error: "feedback_required" }, { status: 400 });
  }

  const order = await getOrderById(orderId);
  if (!order || !isVerifiedPaidOrderStatus(order.orderStatus)) {
    return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  }

  const source = order.channel === "catalog" ? "catalog" : "partner";
  const askOptionalContact = orderNeedsOptionalContact(order);
  const customerName = askOptionalContact ? cleanString(record.customerName) : "";
  const customerPhone = askOptionalContact ? cleanString(record.customerPhone) : "";

  try {
    const saved = await insertOrderFeedback({
      orderId: order.orderId,
      feedbackText,
      source,
      customerName: customerName || null,
      customerPhone: customerPhone || null,
    });
    return NextResponse.json({ ok: true, id: saved.id }, { status: 201 });
  } catch (error) {
    console.error("[order-feedback] insert failed", error);
    return NextResponse.json({ error: "save_failed" }, { status: 500 });
  }
}
