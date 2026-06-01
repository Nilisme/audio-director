import crypto from 'crypto';

export interface TTSVoiceParams {
  name: string;
  languageCode: string;
  modelName: string;
}

export interface TTSRequest {
  text: string;
  prompt?: string;
  voice: TTSVoiceParams;
}

export interface TTSResponse {
  audioContent: string; // Base64 encoded audio
  isMock: boolean;
  hash: string;
}

// 经典的 Mock 演示音频列表 (原厂 Chirp 3 HD / Gemini-TTS 试听链接)
export const MOCK_VOICES: Record<string, string> = {
  Achird: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-achird.wav?hl=zh-cn',
  Aoede: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-aoeda.wav?hl=zh-cn',
  Callirrhoe: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-callirrhoe.wav?hl=zh-cn',
  Fenrir: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-fenrir.wav?hl=zh-cn',
  Kore: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-kore.wav?hl=zh-cn',
  Charon: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-charon.wav?hl=zh-cn',
};

/**
 * 计算参数特征 HASH 码，用于高效率音频缓存层
 */
export function getAudioHash(text: string, voiceName: string, prompt: string = '', modelName: string = ''): string {
  const data = `${text}|${voiceName}|${prompt}|${modelName}`;
  return crypto.createHash('md5').update(data).digest('hex');
}

/**
 * 远程调用 Google Cloud Text-to-Speech API
 */
async function callGcpTTS(req: TTSRequest, apiKey: string): Promise<string> {
  const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      input: {
        text: req.text,
        prompt: req.prompt || undefined,
      },
      voice: {
        languageCode: req.voice.languageCode,
        name: req.voice.name,
        model_name: req.voice.modelName,
      },
      audioConfig: {
        audioEncoding: 'MP3',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Cloud TTS API Error (${response.status}): ${errText}`);
  }

  const result = await response.json();
  if (!result.audioContent) {
    throw new Error('Google Cloud TTS returned empty audioContent.');
  }

  return result.audioContent;
}

/**
 * 获取 Mock 演示音频的 Base64 格式。
 * 为了减轻服务器负载并加快初次访问速度，如果获取失败则降级返回一段极短的静音/预存 Base64 音频。
 */
async function getMockAudioBase64(voiceName: string): Promise<string> {
  const url = MOCK_VOICES[voiceName] || MOCK_VOICES.Kore;
  try {
    const res = await fetch(url);
    if (res.ok) {
      const buffer = await res.arrayBuffer();
      return Buffer.from(buffer).toString('base64');
    }
  } catch (e) {
    console.warn('Failed to fetch mock wav online, using fallback empty mp3 frame:', e);
  }
  // 极短的一帧静音 MP3 数据的 Base64 (防止前端 AudioContext 出错)
  return 'SUQzBAAAAAAAAFRYWFgAAAASAAADbWFqb3JfYnJhbmQAbXA0MgBUWFhYAAAAEgAAA21pbm9yX3ZlcnNpb24AMABUWFhYAAAAHAAAAGNvbXBhdGlibGVfYnJhbmRzAGlzb21tcDQyAFRJVEUAAAAHAAADVGVzdAAvTwAAAAAAAAAAAAAA';
}

/**
 * 核心语音合成调度器
 */
export async function synthesizeSpeech(req: TTSRequest): Promise<TTSResponse> {
  const apiKey = process.env.GOOGLE_API_KEY;
  const hash = getAudioHash(req.text, req.voice.name, req.prompt, req.voice.modelName);

  // 1. 如果配置了 Google API Key，尝试发起真实的 GCP 语音合成请求
  if (apiKey && apiKey.trim() !== '') {
    try {
      console.log(`[TTS] Initiating real GCP TTS request for hash ${hash} [Voice: ${req.voice.name}]`);
      const base64Audio = await callGcpTTS(req, apiKey.trim());
      return {
        audioContent: base64Audio,
        isMock: false,
        hash,
      };
    } catch (err: any) {
      console.error('[TTS] GCP API synthesis failed, falling back to Mock:', err.message);
    }
  }

  // 2. 无密钥或 API 报错时，自动退回到 Mock 演示音频
  console.log(`[TTS] Using high-fidelity Mock fallback for hash ${hash} [Voice: ${req.voice.name}]`);
  const mockBase64 = await getMockAudioBase64(req.voice.name);
  return {
    audioContent: mockBase64,
    isMock: true,
    hash,
  };
}
