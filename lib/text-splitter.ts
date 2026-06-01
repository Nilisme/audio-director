export interface ParagraphSegment {
  id: string;
  type: 'narration' | 'dialogue';
  speaker?: string;
  text: string;
  voiceName: string; // 默认匹配的声音
  prompt: string;    // 段落专属情感 Prompt
}

// 默认的角色音色池
export const DEFAULT_VIRTUAL_ROLES = {
  narration: { name: 'Achird', gender: '男', desc: '旁白 - 稳重男中音' },
  role1: { name: 'Aoede', gender: '女', desc: '女性角色 A - 柔美甜雅' },
  role2: { name: 'Fenrir', gender: '男', desc: '男性角色 B - 阳光俊朗' },
  role3: { name: 'Callirrhoe', gender: '女', desc: '女性角色 C - 活泼俏皮' },
  role4: { name: 'Charon', gender: '男', desc: '男性角色 D - 低沉沉稳' },
};

/**
 * 智能文本切分器：根据换行、标点进行完美的分段，限制单段字数在 500 字以内以获得最佳发音响应
 */
export function splitTextIntoChunks(text: string, maxChunkLength: number = 500): string[] {
  if (!text) return [];
  
  // 1. 先根据换行符进行段落初步切分
  const rawParagraphs = text
    .split(/\r?\n/)
    .map(p => p.trim())
    .filter(p => p.length > 0);

  const finalChunks: string[] = [];

  for (const paragraph of rawParagraphs) {
    if (paragraph.length <= maxChunkLength) {
      finalChunks.push(paragraph);
    } else {
      // 2. 超长段落：根据中文标点（。！？……；.!?...;）进行子句级语义精细切分
      let currentSubChunk = '';
      const sentenceRegex = /[^。！？……；.!?...;]+[。！？……；.!?...;]*/g;
      const sentences = paragraph.match(sentenceRegex) || [paragraph];

      for (const sentence of sentences) {
        if ((currentSubChunk + sentence).length <= maxChunkLength) {
          currentSubChunk += sentence;
        } else {
          if (currentSubChunk) finalChunks.push(currentSubChunk);
          currentSubChunk = sentence;
        }
      }
      if (currentSubChunk) finalChunks.push(currentSubChunk);
    }
  }

  return finalChunks;
}

/**
 * 智能角色识别与配音分轨：通过高精度规则引擎，识别段落是“旁白”还是“角色对话”
 */
export function parseSegments(textChunks: string[]): ParagraphSegment[] {
  // 临时跟踪小说中出现的所有潜在“说话者”
  const parsedSpeakers = new Set<string>();
  
  return textChunks.map((chunk, index) => {
    const id = `seg-${index}-${Math.random().toString(36).substr(2, 9)}`;
    
    // 1. 判断是否为对话（包含中文双引号 “” 或 英文引号 "" 或者是冒号开头的对话）
    const dialogueRegex = /[“"「]([^”"」]+)[”"」]/;
    const dialogueMatch = chunk.match(dialogueRegex);

    if (dialogueMatch) {
      // 提取引号中的核心说话文本
      const conversationText = dialogueMatch[1];
      
      // 尝试匹配说话者：寻找引号前面的主语或引导词 (如：小明说：“...”，或者 李华笑道：“...”)
      // 匹配引号前 2 到 6 个字符里的名字/动词组合
      const speakerRegex = /([A-Z\u4e00-\u9fa5]{2,5})[：:说道笑道喊道问道哭道写道]/;
      const prefixText = chunk.split(dialogueMatch[0])[0];
      const speakerMatch = prefixText.match(speakerRegex);
      
      let speaker = '角色对话';
      if (speakerMatch) {
        speaker = speakerMatch[1].trim();
        parsedSpeakers.add(speaker);
      } else {
        // 如果前面没找到，找后面（如：“...”李明不好意思地说道。）
        const suffixText = chunk.split(dialogueMatch[0])[1];
        if (suffixText) {
          const suffixMatch = suffixText.match(/[，,。.\s]([A-Z\u4e00-\u9fa5]{2,5})[：:说道笑道喊道问道]/);
          if (suffixMatch) {
            speaker = suffixMatch[1].trim();
            parsedSpeakers.add(speaker);
          }
        }
      }

      // 分配一个说话者音色：根据说话者名字动态分配
      let voiceName = DEFAULT_VIRTUAL_ROLES.role1.name; // 默认音色 A
      const speakersArray = Array.from(parsedSpeakers);
      const speakerIdx = speakersArray.indexOf(speaker);
      
      if (speakerIdx === 0) voiceName = DEFAULT_VIRTUAL_ROLES.role1.name;
      else if (speakerIdx === 1) voiceName = DEFAULT_VIRTUAL_ROLES.role2.name;
      else if (speakerIdx === 2) voiceName = DEFAULT_VIRTUAL_ROLES.role3.name;
      else if (speakerIdx >= 3) voiceName = DEFAULT_VIRTUAL_ROLES.role4.name;

      // 提取可能的对话情感
      let prompt = 'You are a character in a novel. Speak naturally and lively.';
      if (chunk.includes('笑') || chunk.includes('喜') || chunk.includes('开心')) {
        prompt = 'Speak in a happy, cheerful and delighted way.';
      } else if (chunk.includes('怒') || chunk.includes('吼') || chunk.includes('骂') || chunk.includes('愤')) {
        prompt = 'Speak in an angry, intense and furious tone.';
      } else if (chunk.includes('哭') || chunk.includes('叹') || chunk.includes('悲') || chunk.includes('哀')) {
        prompt = 'Speak in a sad, emotional, and sorrowful voice.';
      } else if (chunk.includes('轻声') || chunk.includes('悄悄') || chunk.includes('耳语') || chunk.includes('低声')) {
        prompt = 'Speak in a very soft, intimate whisper.';
      }

      return {
        id,
        type: 'dialogue',
        speaker,
        text: chunk,
        voiceName,
        prompt,
      };
    } else {
      // 2. 归类为旁白
      return {
        id,
        type: 'narration',
        text: chunk,
        voiceName: DEFAULT_VIRTUAL_ROLES.narration.name, // 旁白稳重男声
        prompt: 'You are an objective narrator reading a story. Speak clearly and smoothly.',
      };
    }
  });
}
