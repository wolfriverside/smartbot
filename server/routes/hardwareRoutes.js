import { Router } from 'express';
import axios from 'axios';
import { config } from '../config/env.js';

const router = Router();

router.post('/hardware/joint', async (req, res) => {
  try {
    const response = await axios.post(`${config.hardwareBaseUrl}/api/hardware/joint`, req.body);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: `Hardware server offline or error: ${error.message}` });
  }
});

router.post('/hardware/macro', async (req, res) => {
  try {
    const response = await axios.post(`${config.hardwareBaseUrl}/api/hardware/macro`, req.body);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: `Hardware server offline or error: ${error.message}` });
  }
});

export default router;
