import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-4-hydrogen";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

interface ChatMessageInput {
  role: "user" | "assistant";
  content: string;
}

interface ApodPayload {
  date: string;
  title: string;
  explanation: string;
  url: string;
  hdurl?: string;
  media_type: "image" | "video" | string;
  copyright?: string;
}

interface GroundingSource {
  title: string;
  uri: string;
}

function getFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  console.error("[Gemini API Error]", raw);

  if (raw.includes("GEMINI_API_KEY is not configured")) {
    return { status: 500, message: raw };
  }
  if (raw.includes("PERMISSION_DENIED") || raw.includes('"code":403')) {
    return {
      status: 403,
      message:
        "Gemini API permission denied. Please verify your API key in Settings > Secrets.",
    };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes('"code":400')) {
    return {
      status: 400,
      message:
        "Invalid Gemini API request or key. Please check your configuration in Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes('"code":429')) {
    return {
      status: 429,
      message:
        "Gemini API quota or rate limit reached. Please wait a moment and try again.",
    };
  }
  return {
    status: 500,
    message: raw || "Unexpected server error while querying Gemini.",
  };
}

function formatUtcDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

async function fetchLiveNasaApod(
  requestedDate?: string
): Promise<{ apod: ApodPayload; note?: string }> {
  const candidateDates = requestedDate
    ? [requestedDate]
    : ["", formatUtcDateOffset(1), formatUtcDateOffset(2), formatUtcDateOffset(3)];

  let lastStatus = 500;
  let lastErrorMessage = "NASA APOD API unavailable.";

  for (let i = 0; i < candidateDates.length; i++) {
    const candidateDate = candidateDates[i];
    const nasaUrl = new URL("https://api.nasa.gov/planetary/apod");
    nasaUrl.searchParams.set("api_key", "DEMO_KEY");
    if (candidateDate) {
      nasaUrl.searchParams.set("date", candidateDate);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const nasaRes = await fetch(nasaUrl.toString(), {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      if (nasaRes.ok) {
        const apod = (await nasaRes.json()) as ApodPayload;
        const note =
          i > 0
            ? `Today's APOD returned HTTP ${lastStatus} upstream; loaded latest available NASA archive entry (${apod.date}).`
            : undefined;
        return { apod, note };
      }

      lastStatus = nasaRes.status;
      const errorText = await nasaRes.text();
      try {
        const parsed = JSON.parse(errorText) as {
          error?: { message?: string };
          msg?: string;
        };
        lastErrorMessage =
          parsed?.error?.message || parsed?.msg || `NASA APOD returned ${nasaRes.status}.`;
      } catch {
        lastErrorMessage = `NASA APOD returned ${nasaRes.status}.`;
      }

      // If DEMO_KEY rate limit hit (429), stop immediately instead of burning quota
      if (nasaRes.status === 429) {
        break;
      }
    } catch (err) {
      lastStatus = 504;
      lastErrorMessage =
        err instanceof Error ? err.message : "Timed out contacting NASA APOD API.";
    } finally {
      clearTimeout(timer);
    }
  }

  const error = new Error(lastErrorMessage) as Error & { statusCode?: number };
  error.statusCode = lastStatus;
  throw error;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const {
        messages,
        topicFocus = "all",
        apodContext = null,
      } = req.body as {
        messages?: ChatMessageInput[];
        topicFocus?: string;
        apodContext?: {
          title: string;
          date: string;
          explanation: string;
        } | null;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: "Messages array is required." });
        return;
      }

      const ai = getGeminiClient();

      const focusGuidance: Record<string, string> = {
        all: "Cover rocket propulsion, orbital mechanics, astrophysics, and live space missions with equal rigor.",
        propulsion:
          "Emphasize rocket propulsion physics: Tsiolkovsky rocket equation, specific impulse (Isp), chamber pressure, nozzle expansion ratios, propellant chemistry (methalox, hydrolox, kerolox, hypergolics), electric Hall/ion thrusters, and engine power cycles (full-flow staged combustion, expander, gas-generator).",
        orbital:
          "Emphasize orbital mechanics and astrodynamics: Keplerian orbital elements, vis-viva equation, Hohmann and bi-elliptic transfers, patched conics, Oberth effect, Lagrange point stability, nodal precession, and delta-v budgets.",
        missions:
          "Emphasize live and upcoming space missions: verify active mission status, launch dates, spacecraft telemetry, and current milestones using search grounding.",
      };

      const apodSection = apodContext
        ? `\n\nActive NASA APOD Observation Context Loaded by User:\n- Title: ${apodContext.title}\n- Date: ${apodContext.date}\n- NASA Explanation: ${apodContext.explanation}`
        : "";

      const systemInstruction = [
        "You are an expert Aerospace Engineer and Orbital Physicist operating inside a precision space research workbench.",
        "Deliver authoritative, quantitatively grounded answers with exact SI/aerospace units (km/s, m/s, s, kN, MPa, AU, K).",
        "When discussing formulas, format them cleanly in readable notation (e.g., Δv = Isp · g₀ · ln(m₀ / m_f)).",
        "Keep responses structured, crisp, and scannable using markdown headings, bullet lists, and concise tables when comparing parameters.",
        "For questions about live or recent space missions, launches, or spacecraft status, use Google Search grounding to verify up-to-date facts.",
        focusGuidance[topicFocus] ?? focusGuidance.all,
        apodSection,
      ].join(" ");

      const contents = messages.map((msg) => ({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [{ text: msg.content }],
      }));

      let response;
      try {
        response = await ai.models.generateContent({
          model: MODEL_NAME,
          contents,
          config: {
            systemInstruction,
            tools: [{ googleSearch: {} }],
          },
        });
      } catch (searchErr) {
        const msg =
          searchErr instanceof Error ? searchErr.message : String(searchErr);
        console.warn(
          "[Chat] Search-grounded call failed, retrying without search tool:",
          msg
        );
        response = await ai.models.generateContent({
          model: MODEL_NAME,
          contents,
          config: {
            systemInstruction,
          },
        });
      }

      const reply =
        response.text?.trim() ||
        "No analytical output was generated for this query.";

      const rawChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const sources: GroundingSource[] = [];

      for (const chunk of rawChunks) {
        const uri = chunk?.web?.uri;
        const title = chunk?.web?.title;
        if (uri && !seenUris.has(uri)) {
          seenUris.add(uri);
          sources.push({
            uri,
            title: title || new URL(uri).hostname,
          });
        }
      }

      res.json({ reply, sources });
    } catch (err) {
      const friendly = getFriendlyGeminiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.get("/api/apod", async (req: Request, res: Response) => {
    try {
      const dateParam =
        typeof req.query.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
          ? req.query.date
          : undefined;

      let apod: ApodPayload;
      let archiveNote: string | undefined;

      try {
        const liveResult = await fetchLiveNasaApod(dateParam);
        apod = liveResult.apod;
        archiveNote = liveResult.note;
      } catch (nasaErr) {
        const errObj = nasaErr as Error & { statusCode?: number };
        res.status(errObj.statusCode || 502).json({
          error:
            errObj.message ||
            "Unable to retrieve live data from NASA APOD API.",
        });
        return;
      }

      const ai = getGeminiClient();
      const summaryResponse = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          `Title: ${apod.title}`,
          `Date: ${apod.date}`,
          `Media Type: ${apod.media_type}`,
          `NASA Explanation: ${apod.explanation}`,
        ].join("\n"),
        config: {
          systemInstruction:
            "You are an astrophysicist. Summarize the core science, physical mechanisms, and observational significance behind this NASA Astronomy Picture of the Day in exactly 3 concise, high-signal bullet points. Avoid fluff or introductory phrasing.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              domain: {
                type: Type.STRING,
                description:
                  "Short 2-3 word astrophysics discipline (e.g., Stellar Nucleosynthesis, Planetary Dynamics, Deep-Field Cosmology).",
              },
              keyPhenomenon: {
                type: Type.STRING,
                description:
                  "Concise name of the primary physical phenomenon or celestial target.",
              },
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  "Exactly 3 crisp scientific bullet points explaining the physics and astronomy behind this observation.",
              },
            },
            required: ["domain", "keyPhenomenon", "bullets"],
          },
        },
      });

      const rawSummary = (summaryResponse.text ?? "{}").trim();
      let parsedSummary: {
        domain: string;
        keyPhenomenon: string;
        bullets: string[];
      };

      try {
        parsedSummary = JSON.parse(rawSummary) as {
          domain: string;
          keyPhenomenon: string;
          bullets: string[];
        };
      } catch {
        parsedSummary = {
          domain: "Observational Astrophysics",
          keyPhenomenon: apod.title,
          bullets: [
            apod.explanation.split(". ").slice(0, 2).join(". ") + ".",
            "Observation captured and archived via NASA Astronomy Picture of the Day.",
            "Use 'Analyze Observation in Chat' to explore the underlying astrophysics in detail.",
          ],
        };
      }

      const normalizedBullets = Array.isArray(parsedSummary.bullets)
        ? parsedSummary.bullets.slice(0, 3)
        : [];

      res.json({
        apod,
        archiveNote,
        summary: {
          domain: parsedSummary.domain || "Astrophysics",
          keyPhenomenon: parsedSummary.keyPhenomenon || apod.title,
          bullets: normalizedBullets,
        },
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      const friendly = getFriendlyGeminiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Apogee Research server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
