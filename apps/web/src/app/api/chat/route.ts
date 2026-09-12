import { NextResponse } from "next/server";
import { getRouter } from "@growthos/core";
import { z } from "zod";
import type { UsageContext } from "@growthos/ai";


export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { message, context } = body;

    if (!message) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const router = getRouter();

    const systemPrompt = `You are a helpful assistant for GrowthOS. You have access to the following context about the user:
User Name: ${context?.user?.name || "Unknown"}
Email: ${context?.user?.email || "Unknown"}
Organizations: ${JSON.stringify(context?.orgs?.map((o: { name: string }) => o.name) || [])}
Brands: ${JSON.stringify(context?.brands?.map((b: { name: string }) => b.name) || [])}

Answer the user's questions concisely and contextually based on this information.
Important: Always reply with a valid JSON object matching this schema: { "message": "your response" }.`;

    // UsageContext typically requires these properties
    const usageCtx = {
      organizationId: context?.orgs?.[0]?.id || "system",
      brandId: context?.brands?.[0]?.id || undefined,
    };

    const res = await router.runLLM({
      task: "chat",
      input: { message },
      system: systemPrompt,
      prompt: message,
      schema: z.object({ message: z.string() }),
      tier: "cheap",
      ctx: usageCtx as unknown as UsageContext,
    });

    return NextResponse.json({ message: res.data.message });
  } catch (error: unknown) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
