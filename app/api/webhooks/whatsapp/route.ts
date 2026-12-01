import type { NextRequest } from "next/server";
import {
  handleWhatsAppWebhookGetRequest,
  handleWhatsAppWebhookPostRequest,
} from "@/lib/whatsapp/webhook-processor";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleWhatsAppWebhookGetRequest(request);
}

export async function POST(request: NextRequest) {
  return handleWhatsAppWebhookPostRequest(request);
}
