import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let cachedClient = null;
let overrideClient = null;

export const setAiClientOverride = (client) => {
  overrideClient = client;
};

export const getGeminiClient = () => {
  if (overrideClient) return overrideClient;
  if (!env.GEMINI_API_KEY) return null;

  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedClient;
};

export const generateWithTools = async ({ systemInstruction, contents, tools }) => {
  const client = getGeminiClient();
  if (!client) {
    return null;
  }

  try {
    const response = await client.models.generateContent({
      model: env.GEMINI_MODEL,
      contents,
      config: {
        systemInstruction,
        tools,
        temperature: 0.2,
      },
    });
    return response;
  } catch (error) {
    logger.warn('Gemini API unavailable; falling back to deterministic PlayNexa engine', {
      error,
    });
    return null;
  }
};
