import axios from 'axios';
import { config } from '../config/env.js';

export const generateText = async ({ model = config.actionModel, prompt }) => {
  const response = await axios.post(`${config.ollamaBaseUrl}/api/generate`, {
    model,
    prompt,
    stream: false,
  });

  return response.data;
};

export const chatWithTools = async ({ model = config.chatModel, messages, tools }) => {
  const response = await axios.post(`${config.ollamaBaseUrl}/api/chat`, {
    model,
    messages,
    stream: false,
    tools,
  });

  return response.data;
};
