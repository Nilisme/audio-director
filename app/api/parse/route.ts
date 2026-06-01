import { NextRequest, NextResponse } from 'next/server';
import { splitTextIntoChunks, parseSegments } from '@/lib/text-splitter';

export async function POST(req: NextRequest) {
  try {
    const { text } = await req.json();
    if (!text || typeof text !== 'string') {
      return NextResponse.json(
        { error: 'Invalid request: text is required and must be a string' },
        { status: 400 }
      );
    }

    // 1. 进行语义段落切分
    const chunks = splitTextIntoChunks(text);
    
    // 2. 智能提取角色与分轨配音预设
    const segments = parseSegments(chunks);

    return NextResponse.json({
      success: true,
      segments,
      count: segments.length,
    });
  } catch (error: any) {
    console.error('[API Parse Error]:', error);
    return NextResponse.json(
      { error: 'Server failed to parse the text', details: error.message },
      { status: 500 }
    );
  }
}
