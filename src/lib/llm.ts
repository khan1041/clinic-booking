
import { ChatOpenAI } from "@langchain/openai";

export function createAgentModel(temperature = 0.2) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("Please define OPENAI_API_KEY inside .env.local");
  }

  const baseURL = process.env.OPENAI_BASE_URL || "https://openrouter.ai/api/v1";
  const modelName = process.env.LLM_MODEL || "openai/gpt-4o-mini";

  return new ChatOpenAI({
    apiKey,
    model: modelName,
    temperature,
    configuration: {
      baseURL,
      defaultHeaders: {
        "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
        "X-Title": "Clinic Triage & Appointment Agent",
      },
    },
  });
}

