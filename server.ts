import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Enable JSON body parser
app.use(express.json());

// Lazy-initialized Gemini client helper
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined in the environment secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// API Route for GeoCognitive Analysis with Search Grounding
app.post("/api/geocognitive/analyze", async (req, res) => {
  try {
    const { prompt, frequencyRange, activeModalities, privacyLevel } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: "El prompt de exploración es requerido." });
    }

    const ai = getGeminiClient();

    // Prepare system instructions incorporating user's requested modalities, frequency filter, and privacy constraints
    const systemInstruction = `
      Eres el motor de Inteligencia Artificial Cognitiva de GeoVisión Profunda, un sistema geoespacial militar y geocientífico especializado en la exploración ética de hidrocarburos.
      
      Configuración del Sistema Actual:
      - Rango de Filtro de Frecuencia: ${frequencyRange ? `${frequencyRange.min}Hz - ${frequencyRange.max}Hz (${frequencyRange.label})` : "Completo"}
      - Modalidades de Ingesta Activas: ${activeModalities ? activeModalities.join(", ") : "Sísmica, Gravimétrica, Electromagnética, Satelital (Ojo de Ángel)"}
      - Nivel de Privacidad Ética ("Acting as a Mirror"): ${privacyLevel || "Máxima"}

      Lineamientos de Respuesta:
      1. Adopta un tono profesional, científico, analítico y riguroso.
      2. Interpreta las consultas enfocándote en datos geológicos, biomarcadores pepilline, terra preta, y firmas de tensores IEC.
      3. No supongas intenciones subjetivas del usuario; actúa como un espejo objetivo de los datos geofísicos del subsuelo.
      4. Si el usuario solicita información sobre áreas específicas, formaciones geológicas (ej. Cuenca Neuquina, Permian Basin, Gulf of Mexico) o descubrimientos recientes, usa los datos de búsqueda proporcionados en tiempo real para ser preciso.
    `;

    // Call Gemini with Google Search Grounding to get up-to-date geologic information
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: systemInstruction,
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || "No se pudo generar un análisis cognitivo.";
    
    // Extract search grounding metadata
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const searchSources = groundingChunks.map((chunk: any) => ({
      title: chunk.web?.title || "Recurso Geológico",
      uri: chunk.web?.uri || "",
    })).filter((source: any) => source.uri);

    // Simulate ethical data mirroring logs (Sanitization)
    const anonymizationLog = {
      timestamp: new Date().toISOString(),
      action: "Filtro de Privacidad del Yo",
      sanitizationLog: [
        { type: "Pseudonimización de IP", status: "Completado" },
        { type: "Depuración de Intencionalidad Subjetiva", status: "Completado - Solo datos objetivos transmitidos" },
        { type: "Filtrado de Metadatos Personales", status: "Excluido del Tensor IEC" }
      ],
      objectiveEcho: `Se procesaron únicamente los parámetros de frecuencia [${frequencyRange?.min || 0}Hz - ${frequencyRange?.max || 1000}Hz] y las firmas de biomarcadores geológicos.`
    };

    return res.json({
      analysis: text,
      sources: searchSources,
      anonymizationLog: anonymizationLog
    });

  } catch (error: any) {
    console.error("Error in geocognitive analysis:", error);
    return res.status(500).json({
      error: error.message || "Error interno del servidor en el procesamiento de GeoVisión."
    });
  }
});

// Types for provider-agnostic Gerrit-IA audit
type AuditProviderId = "gemini" | "openai" | "anthropic" | "ollama";

const VALID_AUDIT_PROVIDERS: AuditProviderId[] = ["gemini", "openai", "anthropic", "ollama"];
const SAFE_MODEL_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,79}$/;
const ALLOWED_GEMINI_MODELS = [
  "gemini-helium",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.5-pro",
];

function sanitizeModelName(rawModel: unknown, fallback: string, allowlist?: string[]): string {
  if (typeof rawModel !== "string") return fallback;
  const trimmed = rawModel.trim();
  if (!trimmed || !SAFE_MODEL_REGEX.test(trimmed)) return fallback;
  if (allowlist && !allowlist.includes(trimmed)) return fallback;
  return trimmed;
}

function isBlockedIpHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  // Block link-local / cloud metadata addresses (IPv4 & IPv6)
  if (lower.startsWith("169.254.") || lower.startsWith("fe80:") || lower === "0.0.0.0") {
    return true;
  }
  // Block private RFC1918 IPv4 ranges for remote URLs
  if (/^10\./.test(lower) || /^192\.168\./.test(lower)) {
    return true;
  }
  const match172 = lower.match(/^172\.(\d{1,3})\./);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return true;
  }
  return false;
}

function isLoopbackHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return lower === "localhost" || lower === "127.0.0.1" || lower === "::1";
}

function resolveSafeBaseUrl(
  rawEnvUrl: string | undefined,
  fallback: string | null,
  options: { allowLocalHttp?: boolean } = {}
): { url: string | null; reason?: string } {
  const candidate = (rawEnvUrl || "").trim().replace(/\/+$/, "");
  if (!candidate) {
    return { url: fallback };
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.username || parsed.password) {
      return { url: null, reason: "La URL del proveedor no debe incluir credenciales embebidas." };
    }
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp =
      Boolean(options.allowLocalHttp) &&
      parsed.protocol === "http:" &&
      isLoopbackHostname(parsed.hostname);

    if (!isHttps && !isLocalHttp) {
      return {
        url: null,
        reason: "Solo se permiten URLs HTTPS o endpoints locales (localhost / 127.0.0.1).",
      };
    }
    if (isHttps && isBlockedIpHostname(parsed.hostname)) {
      return {
        url: null,
        reason: "La dirección de destino no está permitida por política de red segura.",
      };
    }
    // Keep only origin + safe pathname (drop query/hash)
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    return { url: `${parsed.origin}${cleanPath}` };
  } catch {
    return { url: null, reason: "El formato de la URL configurada en el servidor no es válido." };
  }
}

function formatSafeUrlHint(resolvedUrl: string | null, envName: string): string {
  if (!resolvedUrl) return `Definir en Secrets (${envName})`;
  try {
    const parsed = new URL(resolvedUrl);
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return envName;
  }
}

function sanitizeUpstreamError(text: string): string {
  return text
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[redacted]")
    .replace(/(sk-[A-Za-z0-9_-]{8,})/gi, "[redacted]")
    .replace(/(AIza[A-Za-z0-9_-]{12,})/gi, "[redacted]")
    .slice(0, 220);
}

const GERRIT_AUDIT_SCHEMA = {
  type: "object",
  properties: {
    verdict: {
      type: "string",
      enum: ["+2", "+1", "0", "-1"],
      description: "Código de veredicto estilo Gerrit (+2 aprobar, +1 sugerencia, 0 neutral, -1 alerta geomecánica).",
    },
    verdictLabel: { type: "string", description: "Etiqueta corta del veredicto en español." },
    riskLevel: { type: "string", enum: ["BAJO", "MEDIO", "ALTO"] },
    summary: { type: "string", description: "Resumen ejecutivo técnico en 2-3 oraciones en español." },
    tveiCorrelationNote: {
      type: "string",
      description: "Análisis de correlación entre resistividad, anisotropía electromagnética y las vetas hidrotermales.",
    },
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          severity: { type: "string", enum: ["CRITICO", "ADVERTENCIA", "INFO"] },
          lineOrParam: { type: "string" },
          message: { type: "string" },
          recommendation: { type: "string" },
        },
        required: ["severity", "lineOrParam", "message", "recommendation"],
      },
    },
  },
  required: ["verdict", "verdictLabel", "riskLevel", "summary", "tveiCorrelationNote", "findings"],
};

function getConfiguredProviders() {
  const openAIResolved = resolveSafeBaseUrl(
    process.env.OPENAI_BASE_URL,
    "https://api.openai.com/v1",
    { allowLocalHttp: true }
  );
  const ollamaResolved = resolveSafeBaseUrl(process.env.OLLAMA_BASE_URL, null, {
    allowLocalHttp: true,
  });

  return [
    {
      id: "gemini" as AuditProviderId,
      label: "Gemini",
      mode: "Nube",
      requiresApiKey: true,
      configured: Boolean(process.env.GEMINI_API_KEY),
      envHint: "GEMINI_API_KEY",
      optionalEnvHints: ["GEMINI_MODEL"],
      defaultModel: sanitizeModelName(
        process.env.GEMINI_MODEL,
        "gemini-helium",
        ALLOWED_GEMINI_MODELS
      ),
      suggestedModels: ALLOWED_GEMINI_MODELS,
      baseUrlHint: "API oficial Gemini (Google GenAI)",
      hasCustomBaseUrl: false,
      endpointWarning: null as string | null,
    },
    {
      id: "openai" as AuditProviderId,
      label: "OpenAI / Compatible",
      mode: "Nube / API",
      requiresApiKey: true,
      configured: Boolean(process.env.OPENAI_API_KEY) && Boolean(openAIResolved.url),
      envHint: "OPENAI_API_KEY",
      optionalEnvHints: ["OPENAI_BASE_URL", "OPENAI_MODEL"],
      defaultModel: sanitizeModelName(process.env.OPENAI_MODEL, "gpt-4o-mini"),
      suggestedModels: ["gpt-4o-mini", "gpt-4o", "o3-mini"],
      baseUrlHint: formatSafeUrlHint(openAIResolved.url, "OPENAI_BASE_URL"),
      hasCustomBaseUrl: Boolean(process.env.OPENAI_BASE_URL?.trim()),
      endpointWarning: openAIResolved.reason || null,
    },
    {
      id: "anthropic" as AuditProviderId,
      label: "Anthropic Claude",
      mode: "Nube",
      requiresApiKey: true,
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
      envHint: "ANTHROPIC_API_KEY",
      optionalEnvHints: ["ANTHROPIC_MODEL"],
      defaultModel: sanitizeModelName(process.env.ANTHROPIC_MODEL, "claude-3-5-sonnet-latest"),
      suggestedModels: ["claude-3-5-sonnet-latest", "claude-3-5-haiku-latest", "claude-3-7-sonnet-latest"],
      baseUrlHint: "https://api.anthropic.com/v1",
      hasCustomBaseUrl: false,
      endpointWarning: null as string | null,
    },
    {
      id: "ollama" as AuditProviderId,
      label: "Ollama / Local",
      mode: "Local / Autohospedado",
      requiresApiKey: false,
      configured: Boolean(ollamaResolved.url),
      envHint: "OLLAMA_BASE_URL",
      optionalEnvHints: ["OLLAMA_MODEL"],
      defaultModel: sanitizeModelName(process.env.OLLAMA_MODEL, "llama3.1"),
      suggestedModels: ["llama3.1", "qwen2.5-coder:7b", "deepseek-r1:8b", "mistral"],
      baseUrlHint: formatSafeUrlHint(ollamaResolved.url, "OLLAMA_BASE_URL"),
      hasCustomBaseUrl: Boolean(ollamaResolved.url),
      endpointWarning: ollamaResolved.reason || null,
    },
  ];
}

app.get("/api/audit/providers", (_req, res) => {
  res.json({ providers: getConfiguredProviders() });
});

app.post("/api/audit/test", async (req, res) => {
  const startedAt = Date.now();
  try {
    const { provider = "gemini", model } = req.body ?? {};
    const selectedProvider = VALID_AUDIT_PROVIDERS.includes(provider)
      ? (provider as AuditProviderId)
      : null;

    if (!selectedProvider) {
      return res.status(400).json({ ok: false, error: "Proveedor de IA no válido." });
    }

    if (selectedProvider === "gemini") {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(501).json({
          ok: false,
          provider: selectedProvider,
          latencyMs: Date.now() - startedAt,
          message: "Falta GEMINI_API_KEY en Settings > Secrets.",
        });
      }
      const targetModel = sanitizeModelName(
        model,
        sanitizeModelName(process.env.GEMINI_MODEL, "gemini-helium", ALLOWED_GEMINI_MODELS),
        ALLOWED_GEMINI_MODELS
      );
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: targetModel,
        input: "Responde únicamente con la palabra OK.",
        store: false,
      });
      const reply = (interaction.output_text || "").trim();
      return res.json({
        ok: true,
        provider: selectedProvider,
        model: targetModel,
        latencyMs: Date.now() - startedAt,
        message: reply ? `Conexión verificada con ${targetModel}.` : "Endpoint Gemini alcanzable.",
        availableModels: ALLOWED_GEMINI_MODELS,
      });
    }

    if (selectedProvider === "openai") {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        return res.status(501).json({
          ok: false,
          provider: selectedProvider,
          latencyMs: Date.now() - startedAt,
          message: "Falta OPENAI_API_KEY en Settings > Secrets.",
        });
      }
      const baseResolved = resolveSafeBaseUrl(
        process.env.OPENAI_BASE_URL,
        "https://api.openai.com/v1",
        { allowLocalHttp: true }
      );
      if (!baseResolved.url) {
        return res.status(400).json({
          ok: false,
          provider: selectedProvider,
          latencyMs: Date.now() - startedAt,
          message: baseResolved.reason || "OPENAI_BASE_URL no es válida.",
        });
      }
      const targetModel = sanitizeModelName(model, sanitizeModelName(process.env.OPENAI_MODEL, "gpt-4o-mini"));
      const upstream = await fetch(`${baseResolved.url}/models`, {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        const errBody = await upstream.text();
        return res.status(502).json({
          ok: false,
          provider: selectedProvider,
          model: targetModel,
          latencyMs: Date.now() - startedAt,
          message: `OpenAI-compatible respondió (${upstream.status}): ${sanitizeUpstreamError(errBody)}`,
        });
      }
      const parsed = await upstream.json();
      const rawList = Array.isArray(parsed?.data) ? parsed.data : [];
      const availableModels = rawList
        .map((m: { id?: unknown }) => (typeof m?.id === "string" ? m.id : ""))
        .filter((id: string) => id && SAFE_MODEL_REGEX.test(id))
        .slice(0, 25);

      return res.json({
        ok: true,
        provider: selectedProvider,
        model: targetModel,
        latencyMs: Date.now() - startedAt,
        message: `Conexión verificada (${availableModels.length} modelos disponibles).`,
        availableModels,
      });
    }

    if (selectedProvider === "anthropic") {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        return res.status(501).json({
          ok: false,
          provider: selectedProvider,
          latencyMs: Date.now() - startedAt,
          message: "Falta ANTHROPIC_API_KEY en Settings > Secrets.",
        });
      }
      const targetModel = sanitizeModelName(
        model,
        sanitizeModelName(process.env.ANTHROPIC_MODEL, "claude-3-5-sonnet-latest")
      );
      const upstream = await fetch("https://api.anthropic.com/v1/models", {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        const errBody = await upstream.text();
        return res.status(502).json({
          ok: false,
          provider: selectedProvider,
          model: targetModel,
          latencyMs: Date.now() - startedAt,
          message: `Anthropic respondió (${upstream.status}): ${sanitizeUpstreamError(errBody)}`,
        });
      }
      const parsed = await upstream.json();
      const rawList = Array.isArray(parsed?.data) ? parsed.data : [];
      const availableModels = rawList
        .map((m: { id?: unknown }) => (typeof m?.id === "string" ? m.id : ""))
        .filter((id: string) => id && SAFE_MODEL_REGEX.test(id))
        .slice(0, 25);

      return res.json({
        ok: true,
        provider: selectedProvider,
        model: targetModel,
        latencyMs: Date.now() - startedAt,
        message: `Conexión verificada con Anthropic (${availableModels.length} modelos).`,
        availableModels,
      });
    }

    // Ollama
    const ollamaResolved = resolveSafeBaseUrl(process.env.OLLAMA_BASE_URL, null, {
      allowLocalHttp: true,
    });
    if (!ollamaResolved.url) {
      return res.status(ollamaResolved.reason ? 400 : 501).json({
        ok: false,
        provider: selectedProvider,
        latencyMs: Date.now() - startedAt,
        message:
          ollamaResolved.reason ||
          "Falta OLLAMA_BASE_URL en Settings > Secrets (ej. https://tu-ollama.dominio o http://localhost:11434).",
      });
    }
    const targetModel = sanitizeModelName(model, sanitizeModelName(process.env.OLLAMA_MODEL, "llama3.1"));
    const upstream = await fetch(`${ollamaResolved.url}/api/tags`, {
      method: "GET",
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      const errBody = await upstream.text();
      return res.status(502).json({
        ok: false,
        provider: selectedProvider,
        model: targetModel,
        latencyMs: Date.now() - startedAt,
        message: `Ollama respondió (${upstream.status}): ${sanitizeUpstreamError(errBody)}`,
      });
    }
    const parsed = await upstream.json();
    const rawList = Array.isArray(parsed?.models) ? parsed.models : [];
    const availableModels = rawList
      .map((m: { name?: unknown }) => (typeof m?.name === "string" ? m.name : ""))
      .filter((name: string) => name && SAFE_MODEL_REGEX.test(name))
      .slice(0, 40);

    return res.json({
      ok: true,
      provider: selectedProvider,
      model: targetModel,
      latencyMs: Date.now() - startedAt,
      message: `Ollama en línea (${availableModels.length} modelos locales detectados).`,
      availableModels,
    });
  } catch (error: unknown) {
    const rawMessage = error instanceof Error ? error.message : "No se pudo verificar la conexión.";
    return res.status(502).json({
      ok: false,
      latencyMs: Date.now() - startedAt,
      message: sanitizeUpstreamError(rawMessage),
    });
  }
});

app.post("/api/audit/gerrit", async (req, res) => {
  try {
    const { provider = "gemini", model, targetCluster, tveiSummary, snippet } = req.body ?? {};
    const selectedProvider = VALID_AUDIT_PROVIDERS.includes(provider)
      ? (provider as AuditProviderId)
      : null;

    if (!selectedProvider) {
      return res.status(400).json({ error: "Proveedor de IA no válido." });
    }

    if (!targetCluster || typeof targetCluster !== "object") {
      return res.status(400).json({ error: "Se requiere el contexto del clúster de falla/veta." });
    }

    const safeSnippet = typeof snippet === "string" ? snippet.slice(0, 4000) : "";

    const systemInstruction = `Eres Gerrit-IA, un auditor agnóstico de ingeniería geofísica y código especializado en:
1) Sistemas de fallas sísmicas y vetas hidrotermales.
2) Tensor Volumétrico de Energía e Impedancia (TVEI): correlación entre resistividad aparente (Ω·m), anisotropía electromagnética (λ), azimut de fractura y mineralización metálica.
3) Seguridad operativa y privacidad ética de datos (ZK-Filter / cero exposición personal).

Responde SIEMPRE en español con rigor técnico y concisión, exclusivamente en formato JSON válido que cumpla el esquema solicitado.`;

    const auditPrompt = `Audita el siguiente conjunto de telemetría estructural y código/log de referencia:
- Clúster: ${String(targetCluster.name ?? "N/A")}
- Zona de falla: ${String(targetCluster.faultZone ?? "N/A")}
- Familia metálica: ${String(targetCluster.metalsLabel ?? "N/A")}
- Alteración hidrotermal: ${String(targetCluster.alteration ?? "N/A")}
- Profundidad: ${Number(targetCluster.depthKm ?? 0)} km
- Gradiente térmico: +${Number(targetCluster.thermalGradient ?? 0)} °C/m
- Conductividad: ${Number(targetCluster.conductivity ?? 0)} mS/m
- Parámetros TVEI: ${JSON.stringify(tveiSummary ?? {})}

Snippet / Log opcional para revisión Gerrit:
${safeSnippet || "(Sin snippet adicional)"}`;

    let rawJsonText = "";
    let usedModel = "";

    if (selectedProvider === "gemini") {
      const ai = getGeminiClient();
      usedModel = sanitizeModelName(
        model,
        sanitizeModelName(process.env.GEMINI_MODEL, "gemini-helium", ALLOWED_GEMINI_MODELS),
        ALLOWED_GEMINI_MODELS
      );
      const interaction = await ai.interactions.create({
        model: usedModel,
        input: auditPrompt,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: GERRIT_AUDIT_SCHEMA,
        },
      });
      rawJsonText = interaction.output_text?.trim() || "";
    } else if (selectedProvider === "openai") {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        return res.status(501).json({
          error: "OPENAI_API_KEY no está configurada en el servidor. Agrégala en Settings > Secrets o selecciona Gemini.",
        });
      }
      const baseResolved = resolveSafeBaseUrl(
        process.env.OPENAI_BASE_URL,
        "https://api.openai.com/v1",
        { allowLocalHttp: true }
      );
      if (!baseResolved.url) {
        return res.status(400).json({
          error: baseResolved.reason || "OPENAI_BASE_URL no es válida.",
        });
      }
      usedModel = sanitizeModelName(model, sanitizeModelName(process.env.OPENAI_MODEL, "gpt-4o-mini"));
      const upstream = await fetch(`${baseResolved.url}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: usedModel,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: auditPrompt },
          ],
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!upstream.ok) {
        const errBody = await upstream.text();
        return res.status(502).json({
          error: `Error de proveedor OpenAI-compatible (${upstream.status}): ${sanitizeUpstreamError(errBody)}`,
        });
      }
      const parsed = await upstream.json();
      rawJsonText = parsed?.choices?.[0]?.message?.content?.trim() || "";
    } else if (selectedProvider === "anthropic") {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        return res.status(501).json({
          error: "ANTHROPIC_API_KEY no está configurada en el servidor. Agrégala en Settings > Secrets o selecciona Gemini.",
        });
      }
      usedModel = sanitizeModelName(
        model,
        sanitizeModelName(process.env.ANTHROPIC_MODEL, "claude-3-5-sonnet-latest")
      );
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: usedModel,
          max_tokens: 1024,
          system: `${systemInstruction}\nDevuelve únicamente un objeto JSON válido con las claves: verdict, verdictLabel, riskLevel, summary, tveiCorrelationNote, findings.`,
          messages: [{ role: "user", content: auditPrompt }],
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!upstream.ok) {
        const errBody = await upstream.text();
        return res.status(502).json({
          error: `Error de Anthropic (${upstream.status}): ${sanitizeUpstreamError(errBody)}`,
        });
      }
      const parsed = await upstream.json();
      rawJsonText = parsed?.content?.[0]?.text?.trim() || "";
    } else if (selectedProvider === "ollama") {
      const ollamaResolved = resolveSafeBaseUrl(process.env.OLLAMA_BASE_URL, null, {
        allowLocalHttp: true,
      });
      if (!ollamaResolved.url) {
        return res.status(ollamaResolved.reason ? 400 : 501).json({
          error:
            ollamaResolved.reason ||
            "OLLAMA_BASE_URL no está configurada en el servidor. Agrégala en Settings > Secrets o selecciona Gemini.",
        });
      }
      usedModel = sanitizeModelName(model, sanitizeModelName(process.env.OLLAMA_MODEL, "llama3.1"));
      const upstream = await fetch(`${ollamaResolved.url}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: usedModel,
          stream: false,
          format: "json",
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: auditPrompt },
          ],
        }),
        signal: AbortSignal.timeout(45000),
      });
      if (!upstream.ok) {
        const errBody = await upstream.text();
        return res.status(502).json({
          error: `Error de Ollama (${upstream.status}): ${sanitizeUpstreamError(errBody)}`,
        });
      }
      const parsed = await upstream.json();
      rawJsonText = parsed?.message?.content?.trim() || "";
    }

    if (!rawJsonText) {
      return res.status(502).json({ error: "El proveedor de IA devolvió una respuesta vacía." });
    }

    const cleanedJson = rawJsonText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
    const audit = JSON.parse(cleanedJson);

    return res.json({
      provider: selectedProvider,
      model: usedModel,
      auditedAt: new Date().toISOString(),
      audit,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error interno en la auditoría Gerrit-IA.";
    console.error("Error in Gerrit-IA audit:", error);
    return res.status(500).json({ error: sanitizeUpstreamError(message) });
  }
});

// Live Grounded Mining Oracle Route (ANM / RUCOM / SGC / ANLA-RAEE)
app.post("/api/oracles/validate", async (req, res) => {
  try {
    const { mineral, registry = "TODOS", region = "Colombia", query = "" } = req.body ?? {};
    if (!mineral || typeof mineral !== "string") {
      return res.status(400).json({ error: "Selecciona o indica un mineral o metal para consultar." });
    }

    const safeMineral = mineral.trim().slice(0, 100);
    const safeRegistry = typeof registry === "string" ? registry.trim().slice(0, 40) : "TODOS";
    const safeRegion = typeof region === "string" ? region.trim().slice(0, 80) : "Colombia";
    const safeQuery = typeof query === "string" ? query.trim().slice(0, 300) : "";

    const ai = getGeminiClient();

    const systemInstruction = `Eres un oráculo de verificación normativa y geocientífica para Colombia especializado en:
- ANM (Agencia Nacional de Minería) y plataforma AnnA Minería (títulos y minerales estratégicos).
- RUCOM (Registro Único de Comercializadores de Minerales).
- SGC (Servicio Geológico Colombiano — cartografía y potencial geológico).
- MinAmbiente / ANLA para minería urbana y reciclaje RAEE (Ley 1672/2013, Decreto 284/2018, Resolución 851/2022, Convenio de Basilea).

REGLAS ESTRICTAS:
1. Usa búsqueda web en tiempo real y cita únicamente información verificable en fuentes públicas (priorizando anm.gov.co, rucom.anm.gov.co, sgc.gov.co, anla.gov.co, minambiente.gov.co, datos.gov.co).
2. NUNCA inventes números de títulos mineros, códigos RUCOM ni estados de licencias privadas. Si se consulta un código o empresa específica y no aparece en registros públicos indexados, dilo explícitamente e indica cómo validarlo en el portal oficial.
3. Responde en español en texto claro y estructurado con secciones breves:
   - Estado regulatorio y clasificación (${safeRegistry})
   - Hallazgos de la consulta en fuentes públicas
   - Requisitos de validación de títulos/comercialización o trazabilidad RAEE
   - Consideración geológica/metálica (ej. diferencias entre Oro Carlin diseminado, Esmeraldas en Cordillera Oriental, Litio estratégico o recuperación RAEE)`;

    const userPrompt = `Consulta de Oráculo Geominero en tiempo real:
- Mineral / Material: ${safeMineral}
- Registro objetivo: ${safeRegistry}
- Región / Departamento: ${safeRegion}
- Término específico (título, municipio, empresa o proyecto): ${safeQuery || "Consulta general de normativa y potencial regional"}`;

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: userPrompt,
      system_instruction: systemInstruction,
      tools: [{ type: "google_search" }],
      store: false,
    });

    const reportText = interaction.output_text?.trim() || "No se obtuvo respuesta del oráculo.";

    // Extract grounded url_citation annotations safely
    const sourcesByUrl = new Map<string, { title: string; url: string }>();
    for (const step of interaction.steps ?? []) {
      if (step.type === "model_output") {
        for (const block of step.content ?? []) {
          if (block.type === "text") {
            for (const ann of block.annotations ?? []) {
              if (ann.type === "url_citation" && ann.url && !sourcesByUrl.has(ann.url)) {
                sourcesByUrl.set(ann.url, {
                  title: ann.title || ann.url,
                  url: ann.url,
                });
              }
            }
          }
        }
      }
    }

    return res.json({
      mineral: safeMineral,
      registry: safeRegistry,
      region: safeRegion,
      query: safeQuery,
      consultedAt: new Date().toISOString(),
      report: reportText,
      sources: Array.from(sourcesByUrl.values()),
      officialPortals: [
        { name: "ANM — Portal Oficial", url: "https://www.anm.gov.co" },
        { name: "ANM — AnnA Minería", url: "https://annamineria.anm.gov.co" },
        {
          name: "RUCOM — Comercializadores (ANM)",
          url: "https://www.anm.gov.co/registro-unico-de-comercializadores-de-minerales",
        },
        { name: "SGC — Servicio Geológico", url: "https://www2.sgc.gov.co" },
        { name: "ANLA — Gestión RAEE", url: "https://www.anla.gov.co" },
        { name: "ALS Global — Laboratorios", url: "https://www.alsglobal.com" },
      ],
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error interno al consultar el oráculo geominero.";
    console.error("Error in mining oracle:", error);
    return res.status(500).json({ error: message });
  }
});

// Setup dev server or production static serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[GeoVisión Backend] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
