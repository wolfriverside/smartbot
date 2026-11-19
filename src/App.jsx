import { useState, useEffect, useCallback } from 'react';
import Avatar from './components/Avatar/Avatar';
import DeveloperUI from './components/DeveloperUI/DeveloperUI';
import ArmConfig from './components/ArmConfig/ArmConfig';
import { useMicrophone } from './hooks/useMicrophone';
import { useCameraTrack } from './hooks/useCameraTrack';
import { useChat } from './hooks/useChat';
import { useAppStore } from './store/useAppStore';
import { Mic, MicOff, Video, VideoOff, Settings } from 'lucide-react';
import './App.css';

function App() {
  const { startMicrophone, stopMicrophone } = useMicrophone();
  const { startCamera, stopCamera, stream: videoStream } = useCameraTrack();
  const { isListening, startListening, stopListening, handleSend } = useChat();
  const [textInput, setTextInput] = useState('');
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isWeatherExpanded, setIsWeatherExpanded] = useState(false);
  
  const isMicActive = useAppStore(state => state.isMicActive);
  const isCameraActive = useAppStore(state => state.isCameraActive);
  const toggleDevUI = useAppStore(state => state.toggleDevUI);
  const cameraError = useAppStore(state => state.cameraError);
  const setEyeCoordinates = useAppStore(state => state.setEyeCoordinates);
  const chatHistory = useAppStore(state => state.chatHistory);
  const weatherData = useAppStore(state => state.weatherData);
  const setWeatherData = useAppStore(state => state.setWeatherData);
  const selectedCity = useAppStore(state => state.selectedCity);
  const setSelectedCity = useAppStore(state => state.setSelectedCity);

  // Helper to get weather icon
  const getWeatherIcon = (desc) => {
    if (!desc) return '⛅';
    if (desc.includes('晴')) return '☀️';
    if (desc.includes('雨')) return '🌧️';
    if (desc.includes('雲') || desc.includes('陰')) return '☁️';
    if (desc.includes('雪')) return '❄️';
    if (desc.includes('雷')) return '⛈️';
    return '⛅';
  };


  // Fetch weather data periodically or when selectedCity changes
  useEffect(() => {
    const fetchWeather = async () => {
      try {
        const query = selectedCity ? `?city=${encodeURIComponent(selectedCity)}` : '';
        const res = await fetch(`/api/weather${query}`);
        if (res.ok) {
          const data = await res.json();
          setWeatherData(data);
        }
      } catch (e) {
        console.error("Failed to fetch weather", e);
      }
    };
    fetchWeather();
    const interval = setInterval(fetchWeather, 60000 * 30); // Every 30 mins
    return () => clearInterval(interval);
  }, [selectedCity, setWeatherData]);

  // Handle auto-detect location via GPS
  const triggerAutoDetect = useCallback(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(async pos => {
        const { latitude, longitude } = pos.coords;
        try {
          const resp = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=zh`);
          const geo = await resp.json();
          const city = geo.city || geo.locality || geo.principalSubdivision || '';
          if (city) setSelectedCity(city);
        } catch (err) {
          console.warn('Reverse geocode failed', err);
        }
      }, err => {
        console.log("GPS 定位失敗或遭拒絕，將使用 IP 預設定位", err);
      });
    }
  }, [setSelectedCity]);

  // Initial prompt on load if no city is selected
  useEffect(() => {
    if (!selectedCity) {
      triggerAutoDetect();
    }
  }, [selectedCity, triggerAutoDetect]);

  const onChatSubmit = (e) => {
    e.preventDefault();
    if (textInput.trim()) {
      handleSend(textInput);
      setTextInput('');
    }
  };

  // Sync Chat Speech Recognition with Audio Volume Analyzer
  useEffect(() => {
    if (isListening && !isMicActive) {
      startMicrophone();
    } else if (!isListening && isMicActive) {
      stopMicrophone();
    }
  }, [isListening, isMicActive, startMicrophone, stopMicrophone]);

  // Mouse fallback if camera is off
  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isCameraActive) {
        const x = (e.clientX / window.innerWidth) * 2 - 1;
        const y = (e.clientY / window.innerHeight) * 2 - 1;
        setEyeCoordinates({ x, y });
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [isCameraActive, setEyeCoordinates]);

  return (
    <div className="app-container">
      <header className="app-header">
        <h1>SmartBot Interactive</h1>
        <p className="subtitle">AI Customer Service Assistant</p>
        {/* Hide dev toggle button on mobile */}
        {window.innerWidth > 768 && (
          <button className="dev-toggle-btn" onClick={toggleDevUI}>
            <Settings size={16} /> Debug
          </button>
        )}
      </header>

      {cameraError && (
        <div className="error-banner" style={{ background: '#ef4444', color: 'white', padding: '0.5rem 1rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>
          Camera Error: {cameraError}
        </div>
      )}

      <main className="app-main">
        <div className="avatar-section">
          <Avatar />
          
          {/* Expandable Weather Widget */}
          <div 
            className={`idle-widget-ignore idle-dialog visible ${isWeatherExpanded ? 'expanded' : 'collapsed'}`}
            onClick={(e) => {
              e.stopPropagation();
              setIsWeatherExpanded(!isWeatherExpanded);
            }}
          >
            {!isWeatherExpanded ? (
              <div className="idle-dialog-icon">
                {getWeatherIcon(weatherData?.description)}
              </div>
            ) : (
              <>
                <h4 className="idle-dialog-title">{weatherData?.city || selectedCity || '當地'}目前天氣</h4>
                {weatherData ? (
                  <div className="idle-dialog-content">
                    <div className="idle-dialog-temp">{weatherData.temperature}°C</div>
                    <div className="idle-dialog-desc">{weatherData.description}</div>
                    <div className="idle-dialog-humid">濕度: {weatherData.humidity}%</div>
                  </div>
                ) : (
                  <div className="idle-dialog-loading">載入中...</div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="controls-section" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          
          {/* Chat Interface */}
          <div className="control-card chat-card" style={{ display: 'flex', flexDirection: 'column', height: isChatOpen ? '350px' : 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setIsChatOpen(!isChatOpen)}>
              <h3 style={{ margin: 0 }}>Chat Interaction</h3>
              <span>{isChatOpen ? '▼' : '▲'}</span>
            </div>
            
            {isChatOpen && (
              <>
                <div className="chat-history" style={{ flex: 1, overflowY: 'auto', marginBottom: '1rem', marginTop: '1rem', padding: '0.5rem', background: 'rgba(0,0,0,0.2)', borderRadius: '0.5rem' }}>
                  {chatHistory.length === 0 ? (
                    <div style={{ color: '#64748b', textAlign: 'center', marginTop: '2rem' }}>來跟我說說話吧！</div>
                  ) : (
                    chatHistory.map((msg, i) => (
                      <div key={i} style={{ 
                        marginBottom: '0.5rem', 
                        textAlign: msg.role === 'user' ? 'right' : 'left',
                        color: msg.role === 'user' ? '#93c5fd' : '#f8fafc' 
                      }}>
                        <span style={{ 
                          background: msg.role === 'user' ? 'rgba(59, 130, 246, 0.2)' : 'rgba(71, 85, 105, 0.4)', 
                          padding: '0.4rem 0.8rem', 
                          borderRadius: '1rem',
                          display: 'inline-block',
                          maxWidth: '80%'
                        }}>
                          {msg.content}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                
                <form onSubmit={onChatSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
                  <input 
                    type="text" 
                    value={textInput} 
                    onChange={e => setTextInput(e.target.value)}
                    placeholder="輸入文字..." 
                    style={{ flex: 1, padding: '0.5rem', borderRadius: '0.5rem', border: 'none', background: 'rgba(255,255,255,0.1)', color: 'white' }}
                  />
                  <button type="submit" className="toggle-btn" style={{ padding: '0.5rem 1rem', width: 'auto' }}>送出</button>
                  <button 
                    type="button" 
                    className={`toggle-btn ${isListening ? 'active' : ''}`}
                    onClick={isListening ? stopListening : startListening}
                    style={{ padding: '0.5rem', width: 'auto' }}
                    title="語音輸入"
                  >
                    {isListening ? <Mic className="icon" /> : <MicOff className="icon" />}
                  </button>
                </form>
              </>
            )}
          </div>

          {/* Lower controls: Vision and Environment */}
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <div className="control-card" style={{ flex: 1, minWidth: '200px' }}>
              <h3 style={{ margin: '0 0 1rem 0' }}>Vision Input</h3>
              <button 
                className={`toggle-btn ${isCameraActive ? 'active' : ''}`}
                onClick={isCameraActive ? stopCamera : startCamera}
                style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem' }}
              >
                {isCameraActive ? <Video size={18} /> : <VideoOff size={18} />}
                {isCameraActive ? 'Stop Camera' : 'Start Camera'}
              </button>
              <div className="status-indicator" style={{ marginTop: '0.5rem' }}>
                Tracking: {isCameraActive ? <span className="status-on">Active</span> : <span className="status-off">Mouse Fallback</span>}
              </div>
            </div>

            <div className="control-card" style={{ flex: 1, minWidth: '200px' }}>
              <h3 style={{ margin: '0 0 1rem 0' }}>Environment Settings</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label htmlFor="app-city-select" style={{ color: '#94a3b8', fontSize: '0.9rem' }}>📍 氣象預測地區：</label>
                <select 
                  id="app-city-select" 
                  className="app-city-select"
                  value={selectedCity} 
                  onChange={e => {
                    const val = e.target.value;
                    setSelectedCity(val);
                    if (!val) {
                      triggerAutoDetect();
                    }
                  }}
                >
                  <option value="">-- 自動偵測 --</option>
                  <option value="台北市">台北市</option>
                  <option value="新北市">新北市</option>
                  <option value="桃園市">桃園市</option>
                  <option value="台中市">台中市</option>
                  <option value="台南市">台南市</option>
                  <option value="高雄市">高雄市</option>
                  <option value="基隆市">基隆市</option>
                  <option value="新竹市">新竹市</option>
                  <option value="新竹縣">新竹縣</option>
                  <option value="苗栗縣">苗栗縣</option>
                  <option value="彰化縣">彰化縣</option>
                  <option value="南投縣">南投縣</option>
                  <option value="雲林縣">雲林縣</option>
                  <option value="嘉義市">嘉義市</option>
                  <option value="嘉義縣">嘉義縣</option>
                  <option value="屏東縣">屏東縣</option>
                  <option value="宜蘭縣">宜蘭縣</option>
                  <option value="花蓮縣">花蓮縣</option>
                  <option value="台東縣">台東縣</option>
                  <option value="澎湖縣">澎湖縣</option>
                  <option value="金門縣">金門縣</option>
                  <option value="連江縣">連江縣</option>
                </select>
              </div>
            </div>

            <ArmConfig />
          </div>
          
        </div>
      </main>

      <DeveloperUI videoStream={videoStream} />

      <footer className="app-footer">
        <p>Supports iOS, macOS, Windows, Android. Hardware interface pending.</p>
      </footer>
    </div>
  );
}

export default App;
