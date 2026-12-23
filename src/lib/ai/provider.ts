import { GoogleGenAI } from "@google/genai";
import { getGeminiModels, isGeminiConfigured } from "@/lib/env";
import { AiConfigurationError } from "@/lib/ai/gemini";
import { sanitizeUntrustedText } from "@/lib/security/prompt-guard";

export interface ProviderMessage {
  role: "user" | "assistant";
  content: string;
}

export interface GenerateTextRequest {
  systemInstruction: string;
  messages: ProviderMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  model?: string;
}

export interface GenerateTextResponse {
  text: string;
  model: string;
  provider: "gemini";
  latencyMs: number;
  tokenUsage: {
    promptTokens: number;
    candidatesTokens: number;
    totalTokens: number;
  };
  estimatedCostUsd: number;
}

export interface AiProvider {
  readonly name: string;
  isConfigured(): boolean;
  generateText(req: GenerateTextRequest): Promise<GenerateTextResponse>;
  streamText(
    req: GenerateTextRequest,
    onChunk: (delta: string) => void
  ): Promise<GenerateTextResponse>;
}

/**
 * Estimates Gemini API cost in USD from actual token usage metadata.
 * Pricing values are configurable approximations (Gemini 2.5 Flash tier).
 */
export function estimateGeminiCostUsd(promptTokens: number, candidatesTokens: number): number {
  const inputRatePerM = Number(process.env.GEMINI_INPUT_COST_PER_M || "0.30");
  const outputRatePerM = Number(process.env.GEMINI_OUTPUT_COST_PER_M || "2.50");
  const cost =
    (Math.max(0, promptTokens) / 1_000_000) * inputRatePerM +
    (Math.max(0, candidatesTokens) / 1_000_000) * outputRatePerM;
  return Number(cost.toFixed(6));
}

function getClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new AiConfigurationError();
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
}

export const geminiProvider: AiProvider = {
  name: "gemini",
  isConfigured: isGeminiConfigured,

  async generateText(req: GenerateTextRequest): Promise<GenerateTextResponse> {
    const start = Date.now();
    const ai = getClient();
    const model = req.model || getGeminiModels().chatModel;

    const contents = req.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: sanitizeUntrustedText(m.content, 12000).sanitized }],
    }));

    const res = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: req.systemInstruction,
        temperature: req.temperature ?? 0.3,
        maxOutputTokens: req.maxOutputTokens ?? 1200,
      },
    });

    const promptTokens = res.usageMetadata?.promptTokenCount ?? 0;
    const candidatesTokens = res.usageMetadata?.candidatesTokenCount ?? 0;
    const totalTokens = res.usageMetadata?.totalTokenCount ?? promptTokens + candidatesTokens;

    return {
      text: res.text || "",
      model,
      provider: "gemini",
      latencyMs: Date.now() - start,
      tokenUsage: { promptTokens, candidatesTokens, totalTokens },
      estimatedCostUsd: estimateGeminiCostUsd(promptTokens, candidatesTokens),
    };
  },

  async streamText(
    req: GenerateTextRequest,
    onChunk: (delta: string) => void
  ): Promise<GenerateTextResponse> {
    const start = Date.now();
    const ai = getClient();
    const model = req.model || getGeminiModels().chatModel;

    const contents = req.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: sanitizeUntrustedText(m.content, 12000).sanitized }],
    }));

    const stream = await ai.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction: req.systemInstruction,
        temperature: req.temperature ?? 0.3,
        maxOutputTokens: req.maxOutputTokens ?? 1400,
      },
    });

    let fullText = "";
    let promptTokens = 0;
    let candidatesTokens = 0;
    let totalTokens = 0;

    for await (const chunk of stream) {
      const piece = chunk.text || "";
      if (piece) {
        fullText += piece;
        onChunk(piece);
      }
      if (chunk.usageMetadata) {
        promptTokens = chunk.usageMetadata.promptTokenCount ?? promptTokens;
        candidatesTokens = chunk.usageMetadata.candidatesTokenCount ?? candidatesTokens;
        totalTokens = chunk.usageMetadata.totalTokenCount ?? promptTokens + candidatesTokens;
      }
    }

    return {
      text: fullText,
      model,
      provider: "gemini",
      latencyMs: Date.now() - start,
      tokenUsage: { promptTokens, candidatesTokens, totalTokens },
      estimatedCostUsd: estimateGeminiCostUsd(promptTokens, candidatesTokens),
    };
  },
};

export function getAiProvider(providerName: string = "gemini"): AiProvider {
  // Modular registry — currently backed by Google Gemini
  if (providerName === "gemini" || !providerName) {
    return geminiProvider;
  }
  return geminiProvider;
}
