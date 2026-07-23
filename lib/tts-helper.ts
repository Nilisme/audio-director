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
  speakingRate?: number;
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
  Puck: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-fenrir.wav?hl=zh-cn',
  Leda: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-callirrhoe.wav?hl=zh-cn',
  Orpheus: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-achird.wav?hl=zh-cn',
  Despina: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-aoeda.wav?hl=zh-cn',
  Enceladus: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-charon.wav?hl=zh-cn',
  Triton: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-fenrir.wav?hl=zh-cn',
  Pandora: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-callirrhoe.wav?hl=zh-cn',
  Hyperion: 'https://docs.cloud.google.com/static/text-to-speech/docs/audio/chirp3-hd-achird.wav?hl=zh-cn',
};

/**
 * 计算参数特征 HASH 码，用于高效率音频缓存层
 */
export function getAudioHash(text: string, voiceName: string, prompt: string = '', modelName: string = '', speakingRate: number = 1.0): string {
  const data = `${text}|${voiceName}|${prompt}|${modelName}|${speakingRate}`;
  return crypto.createHash('md5').update(data).digest('hex');
}

/**
 * 纯原生地对 JWT 进行 RS256 签名 (摆脱第三方 JWT 库在 Vercel/Edge 下的兼容性问题)
 */
function signJwt(payload: any, privateKey: string): string {
  const header = {
    alg: 'RS256',
    typ: 'JWT'
  };

  const base64UrlEncode = (str: string) => {
    return Buffer.from(str)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signInput = `${encodedHeader}.${encodedPayload}`;

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signInput);
  const signature = signer.sign(privateKey, 'base64');
  
  const encodedSignature = signature
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${signInput}.${encodedSignature}`;
}

/**
 * 交换 Google OAuth2 服务账号 Token
 */
async function getAccessToken(clientEmail: string, privateKey: string): Promise<string> {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + 3600;

  const payload = {
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token',
    exp: exp,
    iat: iat
  };

  // 神仙级 PEM 私钥自适应提取与自愈重构算法 (百分百终结转义与 Windows/Next.js 环境变量截断问题)
  let cleanKey = privateKey.trim();

  // 1. 级联还原字面量转义的换行符
  cleanKey = cleanKey.replace(/\\n/g, '\n').replace(/\\r/g, '\r');

  // 2. 剥离可能存在的外部单双引号
  if (cleanKey.startsWith('"') && cleanKey.endsWith('"')) {
    cleanKey = cleanKey.slice(1, -1);
  } else if (cleanKey.startsWith("'") && cleanKey.endsWith("'")) {
    cleanKey = cleanKey.slice(1, -1);
  }

  // 3. 再次确保字面量换行已完全翻译
  cleanKey = cleanKey.replace(/\\n/g, '\n');

  // 4. 精确定位 PEM 的起始和结束边界，重构核心 Base64 密文
  const header = '-----BEGIN PRIVATE KEY-----';
  const footer = '-----END PRIVATE KEY-----';
  const headerIdx = cleanKey.indexOf(header);
  const footerIdx = cleanKey.indexOf(footer);

  let formattedPrivateKey = cleanKey;
  if (headerIdx !== -1 && footerIdx !== -1) {
    const core = cleanKey.substring(headerIdx + header.length, footerIdx);
    // 核心自愈：剔除所有的反斜杠、引号、回车、换行、制表符及空格 (绝对不伤及 Base64 核心中珍贵的字母 'n')
    const cleanCore = core.replace(/[\s\\'"“”]/g, '');
    formattedPrivateKey = `${header}\n${cleanCore}\n${footer}`;
  }

  // 🔒 安全诊断日志 (仅输出长度、开头与尾部特征，绝对不泄露真实密码)
  console.log(`[GCP Auth Diagnosing] Processed key length: ${formattedPrivateKey.length} bytes`);
  console.log(`[GCP Auth Diagnosing] Key Prefix: "${formattedPrivateKey.slice(0, 35).replace(/\n/g, '\\n')}"`);
  console.log(`[GCP Auth Diagnosing] Key Suffix: "${formattedPrivateKey.slice(-35).replace(/\n/g, '\\n')}"`);

  const jwt = signJwt(payload, formattedPrivateKey);

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    })
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Failed to exchange Google OAuth2 Token: ${err}`);
  }

  const data = await res.json();
  return data.access_token;
}

/**
 * 调用 Google Cloud Text-to-Speech API
 */
async function callGcpTTS(req: TTSRequest, authHeaderValue: string, isOAuth: boolean = false): Promise<string> {
  // OAuth 模式下直接请求 API，否则在 Query 里带上 API Key
  const url = isOAuth 
    ? 'https://texttospeech.googleapis.com/v1/text:synthesize'
    : `https://texttospeech.googleapis.com/v1/text:synthesize?key=${authHeaderValue}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (isOAuth) {
    headers['Authorization'] = `Bearer ${authHeaderValue}`;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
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
        speakingRate: req.speakingRate || 1.0,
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
 * 获取 Mock 演示音频的 Base64 格式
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
  return 'SUQzBAAAAAAAAFRYWFgAAAASAAADbWFqb3JfYnJhbmQAbXA0MgBUWFhYAAAAEgAAA21pbm9yX3ZlcnNpb24AMABUWFhYAAAAHAAAAGNvbXBhdGlibGVfYnJhbmRzAGlzb21tcDQyAFRJVEUAAAAHAAADVGVzdAAvTwAAAAAAAAAAAAAA';
}

/**
 * 核心语音合成调度器 (多通路鉴权自适应)
 */
export async function synthesizeSpeech(req: TTSRequest): Promise<TTSResponse> {
  const speakingRate = req.speakingRate || 1.0;
  const hash = getAudioHash(req.text, req.voice.name, req.prompt, req.voice.modelName, speakingRate);

  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY;
  const apiKey = process.env.GOOGLE_API_KEY;

  // 1. 优先通道：Service Account 凭证 (完美的 OAuth2 服务端身份校验，支持 aiplatform.endpoints.predict 高级权限)
  if (clientEmail && privateKey && clientEmail.trim() !== '' && privateKey.trim() !== '') {
    try {
      console.log(`[TTS] Initiating high-privilege Service Account OAuth2 synthesis for hash ${hash}...`);
      const token = await getAccessToken(clientEmail, privateKey);
      const base64Audio = await callGcpTTS(req, token, true);
      return {
        audioContent: base64Audio,
        isMock: false,
        hash,
      };
    } catch (err: any) {
      console.error('[TTS] OAuth2 Service Account synthesis failed:', err.message);
    }
  }

  // 2. 次选通道：API Key (常规匿名请求，若请求涉及 Vertex AI 限制，可能会受阻)
  if (apiKey && apiKey.trim() !== '') {
    try {
      console.log(`[TTS] Initiating API Key synthesis for hash ${hash}...`);
      const base64Audio = await callGcpTTS(req, apiKey.trim(), false);
      return {
        audioContent: base64Audio,
        isMock: false,
        hash,
      };
    } catch (err: any) {
      console.error('[TTS] API Key synthesis failed:', err.message);
    }
  }

  // 3. 降级通道：退回高保真 Mock 演示音频
  console.log(`[TTS] Fallback to Mock audio for hash ${hash} [Voice: ${req.voice.name}]`);
  const mockBase64 = await getMockAudioBase64(req.voice.name);
  return {
    audioContent: mockBase64,
    isMock: true,
    hash,
  };
}
