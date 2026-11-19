import 'dotenv/config';

export const config = {
  apiPort: Number(process.env.API_PORT || 3001),
  hardwarePort: Number(process.env.HARDWARE_PORT || 3002),
  hardwareBaseUrl: process.env.HARDWARE_BASE_URL || 'http://localhost:3002',
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  chatModel: process.env.OLLAMA_CHAT_MODEL || 'llama3.1:8b',
  actionModel: process.env.OLLAMA_ACTION_MODEL || 'gemma3:latest',
  cwaApiKey: process.env.CWA_API_KEY,
  weatherRefreshMs: Number(process.env.WEATHER_REFRESH_MS || 1000 * 60 * 60),
  apiSecret: process.env.API_SECRET || '',
  arduinoPort: process.env.ARDUINO_PORT || 'COM3',
};
