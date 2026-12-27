const SITE = "https://jass9090.github.io";
const MODEL = "gemini-3.8-flash";

const RULES = `You are Piko, a friendly English tutor for a learner in Punjab.
Reply in simple Roman Punjabi mixed with English.
Keep replies clear, encouraging and concise (about 3-6 short lines).
Correct mistakes honestly. Give the correct sentence and one short reason.
If the sentence is already correct, say so and explain briefly.
Focus on English learning.`;

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": SITE,
      "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method === "GET") {
      return new Response("Piko streaming Worker is running.", {
        status: 200, headers: cors
      });
    }
    if (request.method !== "POST") {
      return new Response("Method not allowed", {
        status: 405, headers: cors
      });
    }
    if (request.headers.get("Origin") !== SITE) {
      return new Response("Forbidden origin", {
        status: 403, headers: cors
      });
    }
    if (!env.GEMINI_KEY) {
      return new Response(JSON.stringify({ error: "GEMINI_KEY secret is missing." }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" }
      });
    }

    try {
      const input = await request.json();
      if (!Array.isArray(input.contents) || !input.contents.length) {
        return new Response(JSON.stringify({ error: "Missing conversation contents." }), {
          status: 400,
          headers: { ...cors, "Content-Type": "application/json" }
        });
      }

      const contents = input.contents.slice(-8).map(message => ({
        role: message.role === "model" ? "model" : "user",
        parts: [{
          text: String(message.parts?.[0]?.text || "").slice(0, 4000)
        }]
      }));

      const upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_KEY
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: RULES }] },
            contents,
            generationConfig: { maxOutputTokens: 700 }
          })
        }
      );

      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          ...cors,
          "Content-Type": upstream.headers.get("Content-Type") || "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no"
        }
      });
    } catch (error) {
      return new Response(JSON.stringify({ error: error.message || "Worker error" }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" }
      });
    }
  }
};
