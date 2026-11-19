import express from 'express';
import cors from 'cors';
import { SerialPort } from 'serialport';
import 'dotenv/config';

const app = express();
// Hardware server is only called by the main Express server (127.0.0.1:3001).
// No external access needed.
app.use(cors({ origin: false }));
app.use(express.json());

const PORT = Number(process.env.HARDWARE_PORT || 3002);
const ARDUINO_PORT = process.env.ARDUINO_PORT || 'COM3';

// Initialize Serial Port for Arduino
let arduinoPort = null;
try {
  arduinoPort = new SerialPort({
    path: ARDUINO_PORT,
    baudRate: 115200,
    autoOpen: true
  });
  
  arduinoPort.on('open', () => {
    console.log(`✅ [Hardware Server] Serial Port ${ARDUINO_PORT} is open. Ready to talk to Arduino.`);
  });

  arduinoPort.on('data', (data) => {
    console.log("📥 [Hardware Server] Arduino says:", data.toString().trim());
  });

  arduinoPort.on('error', (err) => {
    console.error("❌ [Hardware Server] Serial Port Error: ", err.message);
  });
} catch (e) {
  console.error("❌ [Hardware Server] Failed to initialize Serial Port:", e);
}

// Hardware API: Set individual joint angle
app.post('/api/hardware/joint', (req, res) => {
  const { jointId, angle } = req.body;
  if (!jointId || angle === undefined) {
    return res.status(400).json({ error: 'Missing jointId or angle' });
  }

  if (arduinoPort && arduinoPort.isOpen) {
    const command = `${jointId}:${angle}\n`;
    arduinoPort.write(command, (err) => {
      if (err) {
        console.error("Error writing to Arduino:", err.message);
        return res.status(500).json({ error: err.message });
      }
      console.log(`🤖 [Hardware Server] Sent Joint Command: ${command.trim()}`);
      res.json({ success: true, command: command.trim() });
    });
  } else {
    res.status(500).json({ error: 'Serial port is not open' });
  }
});

// Hardware API: Execute macro (like Wave or Center)
app.post('/api/hardware/macro', (req, res) => {
  const { macro } = req.body;
  if (!macro) {
    return res.status(400).json({ error: 'Missing macro command' });
  }

  if (arduinoPort && arduinoPort.isOpen) {
    const command = `${macro}\n`;
    arduinoPort.write(command, (err) => {
      if (err) {
        console.error("Error writing to Arduino:", err.message);
        return res.status(500).json({ error: err.message });
      }
      console.log(`🤖 [Hardware Server] Sent Macro Command: ${command.trim()}`);
      res.json({ success: true, command: command.trim() });
    });
  } else {
    res.status(500).json({ error: 'Serial port is not open' });
  }
});

// Bind to 127.0.0.1 — only accessible from the main server on the same machine.
app.listen(PORT, '127.0.0.1', () => {
  console.log(`[Hardware Server] running on http://127.0.0.1:${PORT} (localhost-only, port: ${ARDUINO_PORT})`);
});
