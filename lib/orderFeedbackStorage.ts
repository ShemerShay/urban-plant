/**
 * Persist post-purchase feedback linked to an existing order.
 */

import "server-only";

import { sql } from "@/lib/db";

export type OrderFeedbackSource = "catalog" | "partner";

export type InsertOrderFeedbackInput = {
  orderId: string;
  feedbackText: string;
  source: OrderFeedbackSource;
  customerName?: string | null;
  customerPhone?: string | null;
};

export type SavedOrderFeedback = {
  id: string;
  orderId: string;
  feedbackText: string;
  customerName: string | null;
  customerPhone: string | null;
  source: OrderFeedbackSource;
  createdAt: string;
};

function optionalTrimmed(value: string | null | undefined): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed ? trimmed : null;
}

export async function insertOrderFeedback(
  input: InsertOrderFeedbackInput,
): Promise<SavedOrderFeedback> {
  const feedbackText = input.feedbackText.trim();
  if (!feedbackText) {
    throw new Error("feedback_text is required");
  }
  if (input.source !== "catalog" && input.source !== "partner") {
    throw new Error("invalid feedback source");
  }

  const customerName = optionalTrimmed(input.customerName);
  const customerPhone = optionalTrimmed(input.customerPhone);

  const rows = await sql`
    INSERT INTO order_feedback (
      order_id,
      feedback_text,
      customer_name,
      customer_phone,
      source
    )
    VALUES (
      ${input.orderId}::uuid,
      ${feedbackText},
      ${customerName},
      ${customerPhone},
      ${input.source}
    )
    RETURNING
      id,
      order_id,
      feedback_text,
      customer_name,
      customer_phone,
      source,
      created_at
  `;

  const row = rows[0] as
    | {
        id: string;
        order_id: string;
        feedback_text: string;
        customer_name: string | null;
        customer_phone: string | null;
        source: string;
        created_at: string | Date;
      }
    | undefined;

  if (!row) {
    throw new Error("Failed to insert order feedback");
  }

  return {
    id: row.id,
    orderId: row.order_id,
    feedbackText: row.feedback_text,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    source: row.source as OrderFeedbackSource,
    createdAt:
      typeof row.created_at === "string"
        ? row.created_at
        : row.created_at.toISOString(),
  };
}
