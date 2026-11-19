import { Router } from 'express';
import { parseAction, sendChat } from '../services/chatService.js';

const router = Router();

router.post('/action', async (req, res) => {
  const action = await parseAction(req.body.message);
  res.json({ action });
});

router.post('/chat', async (req, res) => {
  const { message, weatherInfo, selectedCity } = req.body;
  if (!message) return res.status(400).json({ error: 'No message provided' });

  try {
    const reply = await sendChat({ message, weatherInfo, selectedCity });
    res.json({ reply });
  } catch (error) {
    console.error('[Chat] Failed:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
