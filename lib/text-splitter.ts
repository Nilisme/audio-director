export interface ParagraphSegment {
  id: string;
  type: 'narration' | 'dialogue';
  index: number;
  text: string;
  voiceName: string; // 指派的音色
  prompt: string;    // 段落专属情感 Prompt
}

/**
 * 纯粹高效的字数/标点切分器
 * 优先按自然段落换行分段，超长段落按标点切分为 150~200 字舒适朗读块
 */
export function splitTextIntoChunks(text: string, targetChunkLength: number = 200): string[] {
  if (!text) return [];

  // 1. 将全文本按标点（。！？\n）拆分为语义子句
  const sentenceRegex = /[^。！？\n]+[。！？\n]*/g;
  const rawSentences = text.match(sentenceRegex) || [text];

  const finalChunks: string[] = [];
  let currentChunk = '';

  for (const rawSentence of rawSentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    // 智能累加：若当前累计未满 150 字，或者加上后不超过 230 字，则继续拼接
    if (currentChunk.length < 150 || (currentChunk + sentence).length <= 230) {
      currentChunk += sentence;
    } else {
      // 已达到约 200 字舒适区间，封闭为独立大段
      if (currentChunk) {
        finalChunks.push(currentChunk);
      }
      currentChunk = sentence;
    }
  }

  if (currentChunk) {
    // 尾部极短残块（<40字）自动融合到上一大段中，避免产生破碎短尾
    if (finalChunks.length > 0 && currentChunk.length < 40) {
      finalChunks[finalChunks.length - 1] += currentChunk;
    } else {
      finalChunks.push(currentChunk);
    }
  }

  return finalChunks;
}

/**
 * 将切好的文本块整理为纯净优雅的段落列表
 */
export function parseSegments(textChunks: string[]): ParagraphSegment[] {
  return textChunks.map((chunk, index) => {
    const id = `seg-${index}-${Math.random().toString(36).substr(2, 9)}`;

    return {
      id,
      type: 'narration',
      index: index + 1,
      text: chunk,
      voiceName: 'Achird',
      prompt: '',
    };
  });
}
