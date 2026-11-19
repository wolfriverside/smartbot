import pool from '../db.js';
import { COUNTIES, normalizeCity } from '../constants/counties.js';
import { config } from '../config/env.js';
import { chatWithTools, generateText } from './ollamaClient.js';
import { calculatorTool, runCalculator } from './calculatorTool.js';
import { getCachedWeather } from './weatherService.js';

const detectCityFromMessage = (message) => {
  const allCities = [...COUNTIES, ...COUNTIES.map(normalizeCity)];

  for (const city of allCities) {
    const shortName = city.substring(0, 2);
    if (message.includes(city) || message.includes(shortName)) {
      return city;
    }
  }

  return null;
};

const buildWeatherContext = ({ message, weatherInfo, selectedCity }) => {
  const detectedCity = detectCityFromMessage(message);
  let foundWeather = detectedCity ? getCachedWeather(detectedCity) : null;

  if (!foundWeather && weatherInfo?.temperature && weatherInfo.temperature !== '--') {
    foundWeather = weatherInfo;
  }

  if (!foundWeather && selectedCity) {
    foundWeather = getCachedWeather(selectedCity);
  }

  if (foundWeather) {
    return `<天氣資訊：${foundWeather.city} 目前 ${foundWeather.temperature} 度，濕度 ${foundWeather.humidity}%，天氣狀況 ${foundWeather.description}>`;
  }

  return '<天氣資訊：目前沒有可靠的即時天氣資料，請自然說明資料暫時不足。>';
};

const buildSystemPrompt = (weatherContext) => {
  const today = new Date().toLocaleDateString('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return `你是 SmartBot，名字是 Tom，是一位親切、簡潔、能協助使用者的 AI 助理。
今天日期是 ${today}。

回答規則：
1. 嚴格使用繁體中文，語氣自然、肯定。絕對不准在結尾反問使用者問題。
2. 如果使用者詢問天氣，優先參考 <天氣資訊>，無法預測未來天氣時請直接坦白。
3. 若需要呈現動作：只有在使用者打招呼或明確要求揮手時加入 [wave]；若對話有趣或要求笑時加入 [smile]。嚴禁自創標籤。請注意，加入標籤時仍必須以文字正常回應，絕對不可以只輸出標籤（例如：你好！[wave]）。
4. 遇到邏輯推理、方向計算或數學應用題時，必須在回答的開頭先寫出「【思考過程】」，詳細列出每一步的推導（例如 X 軸多少、Y 軸多少）。
5. 計算平面相對距離時，必須使用畢氏定理 sqrt(x**2 + y**2)。你絕對不可自己心算，必須將公式交給 calculate 工具運算，最後再依照工具回傳的結果給出精確解答。

${weatherContext}`;
};

const getHistoryMessages = async () => {
  const historyRes = await pool.query('SELECT role, content FROM chat_logs ORDER BY created_at DESC LIMIT 10');
  return historyRes.rows.reverse().map((row) => ({
    role: row.role === 'bot' ? 'assistant' : row.role,
    content: row.content,
  }));
};

export const parseAction = async (message) => {
  if (!message) return 'none';

  try {
    const prompt = `請判斷使用者訊息是否要觸發 SmartBot 動作。
只輸出以下其中一個字：smile、wave、none。

使用者訊息：${message}`;

    const ollamaRes = await generateText({
      model: config.actionModel,
      prompt,
    });

    const replyText = String(ollamaRes.response || '').toLowerCase().trim();
    if (replyText.includes('smile')) return 'smile';
    if (replyText.includes('wave')) return 'wave';
    return 'none';
  } catch (error) {
    console.error('[Action Parser] Failed:', error.message);
    return 'none';
  }
};

export const sendChat = async ({ message, weatherInfo, selectedCity }) => {
  const historyMessages = await getHistoryMessages();
  await pool.query('INSERT INTO chat_logs (role, content) VALUES ($1, $2)', ['user', message]);

  const weatherContext = buildWeatherContext({ message, weatherInfo, selectedCity });
  const systemPrompt = buildSystemPrompt(weatherContext);
  const tools = [calculatorTool];

  const messages = [
    { role: 'system', content: systemPrompt },
    ...historyMessages,
    { role: 'user', content: message },
  ];

  let ollamaRes = await chatWithTools({
    model: config.chatModel,
    messages,
    tools,
  });

  let resMessage = ollamaRes.message;
  messages.push(resMessage);

  if (resMessage?.tool_calls?.length > 0) {
    for (const toolCall of resMessage.tool_calls) {
      if (toolCall.function.name !== 'calculate') continue;

      const { expression, result } = runCalculator(toolCall.function.arguments.expression);
      console.log(`[Tool Used] calculate("${expression}") = ${result}`);

      messages.push({
        role: 'tool',
        content: result,
        name: toolCall.function.name,
      });
    }

    ollamaRes = await chatWithTools({
      model: config.chatModel,
      messages,
      tools,
    });
    resMessage = ollamaRes.message;
  }

  const finalReply = resMessage?.content || '';
  await pool.query('INSERT INTO chat_logs (role, content) VALUES ($1, $2)', ['bot', finalReply]);

  return finalReply;
};
