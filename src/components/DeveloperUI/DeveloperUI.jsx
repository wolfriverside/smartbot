import { useEffect, useRef } from 'react';
import { useAppStore } from '../../store/useAppStore';
import './DeveloperUI.css';

const DeveloperUI = ({ videoStream }) => {
  // Store hooks
  const selectedCity = useAppStore(state => state.selectedCity);
  const setSelectedCity = useAppStore(state => state.setSelectedCity);
  const setWeatherData = useAppStore(state => state.setWeatherData);
  const isBotSpeaking = useAppStore(state => state.isBotSpeaking);
  
  const showDevUI = useAppStore(state => state.showDevUI);
  const cameraFPS = useAppStore(state => state.cameraFPS);
  const cameraBrightness = useAppStore(state => state.cameraBrightness);
  const cameraContrast = useAppStore(state => state.cameraContrast);
  const cameraUniformity = useAppStore(state => state.cameraUniformity);
  const visionDetections = useAppStore(state => state.visionDetections);
  const micFrequencyData = useAppStore(state => state.micFrequencyData);
  const micVolume = useAppStore(state => state.micVolume);
  const isCameraActive = useAppStore(state => state.isCameraActive);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);

  // Attach video stream
  useEffect(() => {
    const video = videoRef.current;
    if (video && videoStream) {
      video.srcObject = videoStream;
      video.play().catch(e => console.error('Play error:', e));
    }
  }, [videoStream, showDevUI, isCameraActive]);

  // Audio visualizer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      if (micFrequencyData.length > 0) {
        const barWidth = (width / micFrequencyData.length) * 2.5;
        let x = 0;
        for (let i = 0; i < micFrequencyData.length; i++) {
          const barHeight = (micFrequencyData[i] / 255) * height;
          ctx.fillStyle = `rgb(${micFrequencyData[i] + 100}, 50, 50)`;
          ctx.fillRect(x, height - barHeight, barWidth, barHeight);
          x += barWidth + 1;
        }
      }
      requestAnimationFrame(draw);
    };
    const req = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(req);
  }, [micFrequencyData]);

  // Vision bounding boxes
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || !isCameraActive) return;
    const ctx = canvas.getContext('2d');
    if (video.videoWidth) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    } else {
      canvas.width = 640;
      canvas.height = 480;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    visionDetections.faces.forEach(face => {
      ctx.strokeRect(face.originX, face.originY, face.width, face.height);
    });
    visionDetections.hands.forEach(hand => {
      ctx.strokeRect(hand.originX, hand.originY, hand.width, hand.height);
    });
  }, [visionDetections, isCameraActive]);

  // Weather fetch effect (runs when city changes or on mount)
  useEffect(() => {
    const fetchWeather = async () => {
      const query = selectedCity ? `?city=${encodeURIComponent(selectedCity)}` : '';
      try {
        const res = await fetch(`/api/weather${query}`);
        const data = await res.json();
        setWeatherData(data);
      } catch (e) {
        console.warn('Fetch weather error', e);
      }
    };
    fetchWeather();
  }, [selectedCity, setWeatherData]);

  // Geolocation handler – invoked by the button
  const handleLocate = () => {
    if (!navigator.geolocation) {
      alert('此瀏覽器不支援定位');
      return;
    }
    navigator.geolocation.getCurrentPosition(async pos => {
      const { latitude, longitude } = pos.coords;
      try {
        const resp = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=zh`);
        const geo = await resp.json();
        const city = geo.city || geo.locality || geo.principalSubdivision || '';
        if (city) setSelectedCity(city);
      } catch (error) {
        console.warn('Reverse geocode failed', error);
      }
    });
  };

  if (!showDevUI) return null;

  return (
    <div className="dev-ui-panel">
      <div className="dev-ui-header">
        <h3>Developer UI / Debugger</h3>
        <div className="city-selector" style={{ marginTop: '0.5rem' }}>
          <span style={{ color: '#94a3b8' }}>目前位置：</span>
          <strong style={{ color: 'white', marginRight: '1rem' }}>{selectedCity || '尚未設定 (自動偵測中)'}</strong>
          <button onClick={handleLocate} className="locate-btn">設定位置 (GPS/IP)</button>
        </div>
      </div>

      {/* Two‑column layout for audio & vision */}
      <div className="dev-ui-content grid-two-columns">
        <div className="dev-section audio-section">
          <h4>Audio Input Analyzer</h4>
          <canvas ref={canvasRef} className="audio-canvas" width="300" height="100" />
          <div className="metrics">
            <p>Normalized Vol: <span>{(micVolume * 100).toFixed(1)}%</span></p>
            <p>Voice Output: {isBotSpeaking ? <span className="status-on">Active</span> : <span className="status-off">Inactive</span>}</p>
          </div>
        </div>
        <div className="dev-section vision-section">
          <h4>Vision Input Preview</h4>
          <div className="video-container">
            {isCameraActive ? (
              <>
                <video ref={videoRef} autoPlay playsInline muted className="preview-video" />
                <canvas ref={overlayCanvasRef} className="vision-overlay" />
              </>
            ) : (
              <div className="placeholder-box">Camera Offline</div>
            )}
          </div>
          <div className="metrics">
            <p>FPS: <span className={cameraFPS > 20 ? 'good' : 'bad'}>{cameraFPS}</span></p>
            <p>Bri: <span>{cameraBrightness}%</span> / Con: <span>{cameraContrast}</span> / Uni: <span>{cameraUniformity}%</span></p>
            <p style={{fontSize: '0.65rem', color: '#64748b'}}>(Bri&lt;15 OR (Uni&lt;60 &amp; Con&lt;15))</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeveloperUI;
