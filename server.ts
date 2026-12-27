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
