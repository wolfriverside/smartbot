import { useAppStore } from '../store/useAppStore';

let globalSerialWriter = null;

export const connectSerial = async () => {
  if (!navigator.serial) {
    alert("您的瀏覽器不支援 Web Serial API！請使用 Google Chrome 桌面版。");
    return false;
  }

  try {
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: 115200 });
    
    const textEncoder = new TextEncoderStream();
    textEncoder.readable.pipeTo(port.writable);
    globalSerialWriter = textEncoder.writable.getWriter();
    
    useAppStore.getState().setIsSerialConnected(true);
    
    port.addEventListener('disconnect', () => {
      globalSerialWriter = null;
      useAppStore.getState().setIsSerialConnected(false);
    });
    
    return true;
  } catch (err) {
    console.error("Web Serial 連線失敗:", err);
    return false;
  }
};

export const sendHardwareCommand = async (type, payload) => {
  const isSerialConnected = useAppStore.getState().isSerialConnected;
  
  if (isSerialConnected && globalSerialWriter) {
    try {
      if (type === 'joint') {
        const cmd = `${payload.jointId}:${payload.angle}\n`;
        await globalSerialWriter.write(cmd);
      } else if (type === 'macro') {
        const cmd = `${payload.macro}\n`;
        await globalSerialWriter.write(cmd);
      }
      return; // 成功透過 Serial 傳送
    } catch (e) {
      console.error("Web Serial 傳送失敗，將退回使用 HTTP API:", e);
    }
  }
  
  // Fallback to HTTP API (Proxy via Vite to port 3001, then to hardware port 3002)
  const url = type === 'joint' ? '/api/hardware/joint' : '/api/hardware/macro';
  try {
    // If the original URL was absolute (e.g. from useCameraTrack hardcoded to localhost:3002)
    // we now use relative path so it works seamlessly over Cloudflare Tunnel or local Dev Server!
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (err) {
    console.error("Hardware API error:", err);
  }
};
