/**
 * Gemini Nano Banana 3 client.
 * Without GEMINI_API_KEY, callers should use mockGenerate instead.
 */

const MODEL = "gemini-nano-banana-3";

export type GeminiGenerateInput = {
  prompt: string;
  referencePngs: Buffer[];
  aspectRatio: "1:1" | "4:3";
  /** Prefer RGBA cutouts for game sprites (Nano Banana 3). */
  transparentBackground?: boolean;
  /** When true, omit aspectRatio so small in-place edits keep source framing. */
  preserveFraming?: boolean;
};

export async function geminiGenerate(input: GeminiGenerateInput): Promise<Buffer> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set");

  // Interactions / generateContent style request for image output.
  // Parameter names follow Google's Nano Banana 3 developer guide.
  const parts: unknown[] = [];
  for (const png of input.referencePngs) {
    parts.push({
      inline_data: {
        mime_type: "image/png",
        data: png.toString("base64"),
      },
    });
  }
  parts.push({ text: input.prompt });

  const imageConfig: Record<string, unknown> = {
    imageSize: "1K",
  };
  if (!input.preserveFraming) {
    imageConfig.aspectRatio = input.aspectRatio;
  }
  if (input.transparentBackground) {
    imageConfig.background = "transparent";
  }

  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseModalities: ["IMAGE", "TEXT"],
      imageConfig,
    },
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini API ${res.status}: ${text.slice(0, 500)}`);
  }
  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ inlineData?: { data?: string }; inline_data?: { data?: string } }> };
    }>;
  };
  const responseParts = json.candidates?.[0]?.content?.parts ?? [];
  for (const p of responseParts) {
    const data = p.inlineData?.data ?? p.inline_data?.data;
    if (data) return Buffer.from(data, "base64");
  }
  throw new Error("Gemini response contained no image");
}

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}
