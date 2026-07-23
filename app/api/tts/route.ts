import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { synthesizeSpeech, getAudioHash } from '@/lib/tts-helper';

// 本地音频持久化缓存目录
const CACHE_DIR = path.join(process.cwd(), '.audio_cache');

/**
 * 确保缓存目录存在
 */
function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { text, prompt, voice, speakingRate = 1.0 } = body;

    if (!text || !voice || !voice.name) {
      return NextResponse.json(
        { error: 'Invalid request parameters. "text" and "voice.name" are required.' },
        { status: 400 }
      );
    }

    const name = voice.name;
    const languageCode = voice.languageCode || 'zh-CN';
    const modelName = voice.modelName || 'gemini-2.5-flash-tts';
    
    // 1. 计算当前参数的唯一 Hash 指纹 (包含语速)
    const hash = getAudioHash(text, name, prompt, modelName, Number(speakingRate) || 1.0);
    
    // 我们根据音色来推断文件的实际后缀名。Mock 的音色是 wav，真实的 GCP 编码是 MP3。
    // 为了兼容，我们都保存为实际数据流，扩展名可以使用 .audio
    ensureCacheDir();
    const cacheFilePath = path.join(CACHE_DIR, `${hash}.audio`);
    const metaFilePath = path.join(CACHE_DIR, `${hash}.json`);

    // 2. 检查缓存是否命中
    if (fs.existsSync(cacheFilePath) && fs.existsSync(metaFilePath)) {
      console.log(`[Cache Hit] Serving cached audio for hash: ${hash}`);
      const audioBuffer = fs.readFileSync(cacheFilePath);
      const metaData = JSON.parse(fs.readFileSync(metaFilePath, 'utf8'));

      const isBinary = req.nextUrl.searchParams.get('format') === 'binary';
      if (isBinary) {
        return new NextResponse(audioBuffer, {
          headers: {
            'Content-Type': metaData.isMock ? 'audio/wav' : 'audio/mpeg',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
      }

      return NextResponse.json({
        success: true,
        audioContent: audioBuffer.toString('base64'),
        isMock: metaData.isMock,
        hash,
        fromCache: true,
      });
    }

    // 3. 缓存未命中，调用合成器进行合成
    const ttsResult = await synthesizeSpeech({
      text,
      prompt,
      voice: { name, languageCode, modelName },
      speakingRate: Number(speakingRate) || 1.0,
    });

    const audioBuffer = Buffer.from(ttsResult.audioContent, 'base64');

    // 4. 异步持久化写入缓存，避免阻塞当前请求响应
    try {
      fs.writeFileSync(cacheFilePath, audioBuffer);
      fs.writeFileSync(
        metaFilePath,
        JSON.stringify({ isMock: ttsResult.isMock, timestamp: Date.now() })
      );
      console.log(`[Cache Saved] Audio cached successfully for hash: ${hash}`);
    } catch (cacheErr) {
      console.warn('[Cache Error] Failed to write cache files:', cacheErr);
    }

    // 5. 根据请求格式，返回二进制音频流或 Base64 JSON
    const isBinary = req.nextUrl.searchParams.get('format') === 'binary';
    if (isBinary) {
      return new NextResponse(audioBuffer, {
        headers: {
          'Content-Type': ttsResult.isMock ? 'audio/wav' : 'audio/mpeg',
        },
      });
    }

    return NextResponse.json({
      success: true,
      audioContent: ttsResult.audioContent,
      isMock: ttsResult.isMock,
      hash,
      fromCache: false,
    });
  } catch (error: any) {
    console.error('[API TTS Error]:', error);
    return NextResponse.json(
      { error: 'TTS synthesis failed', details: error.message },
      { status: 500 }
    );
  }
}
