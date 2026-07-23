/**
 * 极简高效的原生 Web Audio 拼接器与高保真 WAV 编码工具
 */

/**
 * 将 AudioBuffer 转化为标准的 16-bit PCM WAV 格式 Blob (零第三方库依赖)
 */
export function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  
  const resultLength = buffer.length * numChannels * 2;
  const headerLength = 44;
  const arrayBuffer = new ArrayBuffer(headerLength + resultLength);
  const dataView = new DataView(arrayBuffer);

  const writeString = (offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      dataView.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  // 1. RIFF 标识与总文件长度
  writeString(0, 'RIFF');
  dataView.setUint32(4, 36 + resultLength, true);
  writeString(8, 'WAVE');

  // 2. fmt 子块信息
  writeString(12, 'fmt ');
  dataView.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
  dataView.setUint16(20, format, true); // AudioFormat
  dataView.setUint16(22, numChannels, true);
  dataView.setUint32(24, sampleRate, true);
  dataView.setUint32(28, sampleRate * numChannels * (bitDepth / 8), true); // ByteRate
  dataView.setUint16(32, numChannels * (bitDepth / 8), true); // BlockAlign
  dataView.setUint16(34, bitDepth, true);

  // 3. data 数据子块
  writeString(36, 'data');
  dataView.setUint32(40, resultLength, true);

  // 4. 交错写入多声道 PCM 采样数据
  let offset = 44;
  const channels: Float32Array[] = [];
  for (let i = 0; i < numChannels; i++) {
    channels.push(buffer.getChannelData(i));
  }

  for (let i = 0; i < buffer.length; i++) {
    for (let channel = 0; channel < numChannels; channel++) {
      // 幅度钳制 [-1, 1] 转换为 16-bit 符号整数
      const sample = Math.max(-1, Math.min(1, channels[channel][i]));
      const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      dataView.setInt16(offset, intSample, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * 将多个音频 Blob/URL 拼装为一个有声书全章完整音频
 * @param urls 音频 Blob URL 数组
 * @param gapSeconds 段落之间的自然呼吸停顿（秒），默认 0.3s
 */
export async function mergeAudioUrls(urls: string[], gapSeconds: number = 0.3): Promise<Blob> {
  if (!urls || urls.length === 0) {
    throw new Error('没有包含可合并的音频链接');
  }

  // 校验浏览器环境兼容性
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) {
    throw new Error('当前浏览器不支持 Web Audio API');
  }

  const audioCtx = new AudioContextClass();
  const audioBuffers: AudioBuffer[] = [];

  // 1. 逐个异步抓取并解码音频
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const arrayBuffer = await res.arrayBuffer();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      audioBuffers.push(audioBuffer);
    } catch (err) {
      console.warn(`[AudioMerger] 音频片段 ${url} 解码失败，自动跳过该段落:`, err);
    }
  }

  // 关闭主上下文释放系统资源
  audioCtx.close();

  if (audioBuffers.length === 0) {
    throw new Error('所有音频片段解码失败，无法生成合并文件');
  }

  // 2. 计算输出采样参数与总时间轴帧数
  const numberOfChannels = Math.max(...audioBuffers.map((b) => b.numberOfChannels));
  const sampleRate = audioBuffers[0].sampleRate;
  const gapSamples = Math.floor(gapSeconds * sampleRate);

  let totalLengthSamples = 0;
  for (let i = 0; i < audioBuffers.length; i++) {
    totalLengthSamples += audioBuffers[i].length;
    if (i < audioBuffers.length - 1) {
      totalLengthSamples += gapSamples;
    }
  }

  // 3. 建立离线渲染上下文 OfflineAudioContext
  const OfflineContextClass = window.OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  const offlineCtx = new OfflineContextClass(numberOfChannels, totalLengthSamples, sampleRate);

  let currentSampleOffset = 0;
  for (let i = 0; i < audioBuffers.length; i++) {
    const buffer = audioBuffers[i];
    const source = offlineCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(offlineCtx.destination);

    const startTime = currentSampleOffset / sampleRate;
    source.start(startTime);

    currentSampleOffset += buffer.length + gapSamples;
  }

  // 4. 渲染完整的合并 Buffer 并编码为 WAV Blob
  const renderedBuffer = await offlineCtx.startRendering();
  return audioBufferToWav(renderedBuffer);
}

/**
 * 触发浏览器原生文件下载
 */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
