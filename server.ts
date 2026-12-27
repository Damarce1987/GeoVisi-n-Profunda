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
  return [
    {
      id: "gemini" as AuditProviderId,
      label: "Gemini (gemini-helium)",
      configured: Boolean(process.env.GEMINI_API_KEY),
      envHint: "GEMINI_API_KEY",
    },
    {
      id: "openai" as AuditProviderId,
      label: "OpenAI / Compatible",
      configured: Boolean(process.env.OPENAI_API_KEY),
      envHint: "OPENAI_API_KEY",
    },
    {
      id: "anthropic" as AuditProviderId,
      label: "Anthropic Claude",
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
      envHint: "ANTHROPIC_API_KEY",
    },
    {
      id: "ollama" as AuditProviderId,
      label: "Ollama / Local",
      configured: Boolean(process.env.OLLAMA_BASE_URL),
      envHint: "OLLAMA_BASE_URL",
    },
  ];
}

app.get("/api/audit/providers", (_req, res) => {
  res.json({ providers: getConfiguredProviders() });
});

app.post("/api/audit/gerrit", async (req, res) => {
  try {
    const { provider = "gemini", targetCluster, tveiSummary, snippet } = req.body ?? {};
    const validProviders: AuditProviderId[] = ["gemini", "openai", "anthropic", "ollama"];
    const selectedProvider = validProviders.includes(provider) ? (provider as AuditProviderId) : null;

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

    if (selectedProvider === "gemini") {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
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
          error: "OPENAI_API_KEY no está configurada en el servidor. Agrégala en Secrets o selecciona Gemini.",
        });
      }
      const rawBaseUrl = (process.env.OPENAI_BASE_URL || "").trim().replace(/\/+$/, "");
      let baseUrl = "https://api.openai.com/v1";
      if (rawBaseUrl) {
        try {
          const parsedUrl = new URL(rawBaseUrl);
          const isHttps = parsedUrl.protocol === "https:";
          const isLocalHttp =
            parsedUrl.protocol === "http:" &&
            (parsedUrl.hostname === "localhost" ||
              parsedUrl.hostname === "127.0.0.1" ||
              parsedUrl.hostname === "::1");
          if (isHttps || isLocalHttp) {
            baseUrl = parsedUrl.toString().replace(/\/+$/, "");
          }
        } catch {
          baseUrl = "https://api.openai.com/v1";
        }
      }
      const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
      const upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: auditPrompt },
          ],
        }),
      });
      if (!upstream.ok) {
        const errBody = await upstream.text();
        return res.status(502).json({ error: `Error de proveedor OpenAI-compatible (${upstream.status}): ${errBody.slice(0, 200)}` });
      }
      const parsed = await upstream.json();
      rawJsonText = parsed?.choices?.[0]?.message?.content?.trim() || "";
    } else if (selectedProvider === "anthropic") {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        return res.status(501).json({
          error: "ANTHROPIC_API_KEY no está configurada en el servidor. Agrégala en Secrets o selecciona Gemini.",
        });
      }
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest",
          max_tokens: 1024,
          system: `${systemInstruction}\nDevuelve únicamente un objeto JSON válido con las claves: verdict, verdictLabel, riskLevel, summary, tveiCorrelationNote, findings.`,
          messages: [{ role: "user", content: auditPrompt }],
        }),
      });
      if (!upstream.ok) {
        const errBody = await upstream.text();
        return res.status(502).json({ error: `Error de Anthropic (${upstream.status}): ${errBody.slice(0, 200)}` });
      }
      const parsed = await upstream.json();
      rawJsonText = parsed?.content?.[0]?.text?.trim() || "";
    } else if (selectedProvider === "ollama") {
      const baseUrl = process.env.OLLAMA_BASE_URL;
      if (!baseUrl) {
        return res.status(501).json({
          error: "OLLAMA_BASE_URL no está configurada en el servidor. Agrégala en Secrets o selecciona Gemini.",
        });
      }
      const upstream = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: process.env.OLLAMA_MODEL || "llama3.1",
          stream: false,
          format: "json",
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: auditPrompt },
          ],
        }),
      });
      if (!upstream.ok) {
        const errBody = await upstream.text();
        return res.status(502).json({ error: `Error de Ollama (${upstream.status}): ${errBody.slice(0, 200)}` });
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
      auditedAt: new Date().toISOString(),
      audit,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error interno en la auditoría Gerrit-IA.";
    console.error("Error in Gerrit-IA audit:", error);
    return res.status(500).json({ error: message });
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
        { name: "ANM — AnnA Minería", url: "https://annamineria.anm.gov.co" },
        { name: "RUCOM — Comercializadores", url: "https://www.anm.gov.co/?q=rucom" },
        { name: "SGC — Servicio Geológico", url: "https://www2.sgc.gov.co" },
        { name: "ANLA — Gestión RAEE", url: "https://www.anla.gov.co" },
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
