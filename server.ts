import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.post('/api/insight', async (req: Request, res: Response) => {
    const rawCountry = typeof req.body?.country === 'string' ? req.body.country.trim() : '';
    const rawLanguage = typeof req.body?.language === 'string' ? req.body.language.trim() : 'English';

    if (!rawCountry || rawCountry.length > 100) {
      res.status(400).json({ error: 'A valid country name is required.' });
      return;
    }

    const language = rawLanguage.slice(0, 50) || 'English';
    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({ error: 'Gemini API key is not configured.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Provide information about how ${rawCountry} celebrates New Year (the transition to 2027). Include a common greeting in their language, one unique tradition, and a fun fact. Respond in ${language}.`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              country: { type: 'string' },
              tradition: { type: 'string' },
              greeting: { type: 'string' },
              funFact: { type: 'string' },
            },
            required: ['country', 'tradition', 'greeting', 'funFact'],
          },
        },
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        res.status(502).json({ error: 'No insight returned from Gemini.' });
        return;
      }

      const data = JSON.parse(text);
      res.json(data);
    } catch (error) {
      console.error('Error fetching insight from Gemini:', error);
      const status = (error as { status?: number })?.status;
      if (status === 429) {
        res.status(429).json({ error: 'Rate limit reached. Please try again shortly.' });
        return;
      }
      if (status === 400 || status === 403) {
        res.status(status).json({ error: 'Gemini API key error. Please check Settings > Secrets.' });
        return;
      }
      res.status(500).json({ error: 'Failed to load celebration insight.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req: Request, res: Response, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        res.sendFile(path.join(distPath, 'index.html'));
        return;
      }
      next();
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
