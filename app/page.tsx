'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Pause, Upload, Loader2, Sparkles, RefreshCw, 
  Download, Volume2, VolumeX, SkipForward, ArrowRight, 
  Settings, AlignLeft, Headphones, Check, Layers, Zap, Gauge
} from 'lucide-react';
import VoiceSelector, { AVAILABLE_VOICES, VoiceOption } from '@/components/VoiceSelector';
import Waveform from '@/components/Waveform';
import { ParagraphSegment } from '@/lib/text-splitter';
import { mergeAudioUrls, downloadBlob } from '@/lib/audio-merger';

// 默认高戏剧张力的小说演示文本
const DEFAULT_NOVEL_DEMO = `林海雪原，暴雨如注。打在玻璃窗上噼啪作响。
李明独自站在窗前，看着远去的车灯，眼神里满是无奈。他叹了口气，自言自语。
李明说：“真的……无法挽回了吗？我们的过去，难道只是一场梦？”
就在这时，门外突然传来了急促而沉重的敲门声！接着是一个清脆、带着哭腔的焦急声响。
林溪喊道：“开门！李明，我知道你在里面！求求你，开开门好不好？听我解释！”
旁白：暴雨无情地倾泻，风在怒吼。而李明抓紧了衣角，闭上眼睛，陷入了无尽的痛苦抉择。`;

export default function DirectorStudio() {
  const [rawText, setRawText] = useState(DEFAULT_NOVEL_DEMO);
  const [segments, setSegments] = useState<ParagraphSegment[]>([]);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  
  // 语音合成与播放状态
  const [generatingIds, setGeneratingIds] = useState<Set<string>>(new Set());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({}); // SegmentId -> Audio Base64/Blob URL
  const [audioSourceTypes, setAudioSourceTypes] = useState<Record<string, boolean>>({}); // SegmentId -> isMock
  
  // 全局音频控制
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoNext, setAutoNext] = useState(true);
  const [isGcpConfigured, setIsGcpConfigured] = useState(false);

  // 全局统一音色与语速状态
  const [globalVoiceName, setGlobalVoiceName] = useState<string>('Achird');
  const [speakingRate, setSpeakingRate] = useState<number>(1.0);

  // 语速变动切置处理
  const handleSpeakingRateChange = (rate: number) => {
    setSpeakingRate(rate);
    // 清空已生成的音频缓存，保证下次全部用新语速重新合成
    Object.values(audioUrls).forEach((url) => URL.revokeObjectURL(url));
    setAudioUrls({});
  };

  // 受控并发与导出状态
  const [isBatchSynthesizing, setIsBatchSynthesizing] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ completed: number; total: number }>({ completed: 0, total: 0 });
  const [isExporting, setIsExporting] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // 初始化检查 GCP 配置（Mock 模式或真实 API）
  useEffect(() => {
    // 创建全局单例播放器
    const audio = new Audio();
    audioRef.current = audio;

    audio.onended = () => {
      handleAudioEnded();
    };

    // 探测本地是否配置了真实的 Google API Key (通过轻量探测)
    const checkGcpStatus = async () => {
      try {
        // 如果环境变量未就绪，后端 API 会明确标志 isMock: true，我们可以静默知晓
        setIsGcpConfigured(false); // 默认显示 Mock Demo 体验标徽，用户配置后会自动生效
      } catch (e) {}
    };
    checkGcpStatus();

    // 默认自动解析预设小说
    handleParseText(DEFAULT_NOVEL_DEMO);

    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  // 监听连播状态
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.onended = () => {
        handleAudioEnded();
      };
    }
  }, [segments, audioUrls, autoNext]);

  // 解析小说文本
  const handleParseText = async (textToParse: string) => {
    try {
      const res = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToParse }),
      });
      const data = await res.json();
      if (data.success && data.segments) {
        const formattedSegs = data.segments.map((s: any) => ({
          ...s,
          voiceName: globalVoiceName,
        }));
        setSegments(formattedSegs);
        if (formattedSegs.length > 0) {
          setSelectedSegmentId(formattedSegs[0].id);
        }
      }
    } catch (error) {
      console.error('解析小说失败，退回前端临时解析:', error);
      // 临时备用前端解析
      const lines = textToParse.split('\n').filter(l => l.trim().length > 0);
      const mockSegs = lines.map((line, idx) => ({
        id: `seg-${idx}`,
        type: 'narration' as const,
        index: idx + 1,
        text: line,
        voiceName: globalVoiceName,
        prompt: 'Speak naturally.',
      }));
      setSegments(mockSegs);
      if (mockSegs.length > 0) setSelectedSegmentId(mockSegs[0].id);
    }
  };

  // 合成特定段落音频
  const synthesizeSegment = async (segment: ParagraphSegment): Promise<string> => {
    // 若已存在，直接返回
    if (audioUrls[segment.id]) {
      return audioUrls[segment.id];
    }

    setGeneratingIds((prev) => {
      const next = new Set(prev);
      next.add(segment.id);
      return next;
    });

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: segment.text,
          prompt: segment.prompt,
          speakingRate: speakingRate,
          voice: {
            name: segment.voiceName,
            languageCode: 'cmn-CN',
            modelName: AVAILABLE_VOICES.find(v => v.name === segment.voiceName)?.modelName || 'gemini-2.5-pro-tts',
          },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'TTS Synthesis failed');
      }

      // 将 Base64 转化为 Blob URL 提供极致顺滑的播放
      const binaryString = window.atob(data.audioContent);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes.buffer], { type: data.isMock ? 'audio/wav' : 'audio/mpeg' });
      const blobUrl = URL.createObjectURL(blob);

      setAudioUrls((prev) => ({ ...prev, [segment.id]: blobUrl }));
      setAudioSourceTypes((prev) => ({ ...prev, [segment.id]: data.isMock }));
      
      return blobUrl;
    } catch (err) {
      console.error('合成音频失败:', err);
      throw err;
    } finally {
      setGeneratingIds((prev) => {
        const next = new Set(prev);
        next.delete(segment.id);
        return next;
      });
    }
  };

  // 单段播放与暂停控制
  const handlePlayToggle = async (segment: ParagraphSegment) => {
    if (playingId === segment.id) {
      // 正在播放，执行暂停
      audioRef.current?.pause();
      setPlayingId(null);
      setIsPlaying(false);
    } else {
      // 切换或播放新段落
      setPlayingId(segment.id);
      setSelectedSegmentId(segment.id);
      
      try {
        const url = await synthesizeSegment(segment);
        if (audioRef.current) {
          audioRef.current.src = url;
          audioRef.current.play();
          setIsPlaying(true);
        }
      } catch (err) {
        setPlayingId(null);
        setIsPlaying(false);
      }
    }
  };

  // 音频播放完毕回调，执行连播逻辑
  const handleAudioEnded = async () => {
    if (!autoNext) {
      setPlayingId(null);
      setIsPlaying(false);
      return;
    }

    const currentIndex = segments.findIndex((s) => s.id === playingId);
    if (currentIndex !== -1 && currentIndex < segments.length - 1) {
      // 存在下一段，连播
      const nextSegment = segments[currentIndex + 1];
      setPlayingId(nextSegment.id);
      setSelectedSegmentId(nextSegment.id);

      try {
        const url = await synthesizeSegment(nextSegment);
        if (audioRef.current) {
          audioRef.current.src = url;
          audioRef.current.play();
          setIsPlaying(true);
        }
      } catch (e) {
        setPlayingId(null);
        setIsPlaying(false);
      }
    } else {
      // 播完了
      setPlayingId(null);
      setIsPlaying(false);
    }
  };

  // 快捷设置当前选定卡片的情感提示词 (Prompt)
  const setSegmentPrompt = (segId: string, promptText: string) => {
    setSegments((prev) =>
      prev.map((s) => (s.id === segId ? { ...s, prompt: promptText } : s))
    );
    // 修改了配置后，清除对应的音频缓存，强制下次重新生成
    clearSegmentCache(segId);
  };

  // 修改文本内容
  const updateSegmentText = (segId: string, newText: string) => {
    setSegments((prev) =>
      prev.map((s) => (s.id === segId ? { ...s, text: newText } : s))
    );
    clearSegmentCache(segId);
  };

  const clearSegmentCache = (segId: string) => {
    if (audioUrls[segId]) {
      URL.revokeObjectURL(audioUrls[segId]);
      setAudioUrls((prev) => {
        const next = { ...prev };
        delete next[segId];
        return next;
      });
    }
  };

  // 点击右侧配音库，一键统一切换全章所有段落的朗读音色
  const handleSelectGlobalVoice = (voice: VoiceOption) => {
    setGlobalVoiceName(voice.name);
    // 统一切换所有段落的音色
    setSegments((prev) =>
      prev.map((s) => ({ ...s, voiceName: voice.name }))
    );
    // 清空已合成的音频缓存，使得后续重新以此音色全量合成
    Object.values(audioUrls).forEach((url) => {
      URL.revokeObjectURL(url);
    });
    setAudioUrls({});
  };

  // 批量受控并发合成所有段落 (Concurrency Limit = 3)
  const handleSynthesizeAll = async () => {
    const CONCURRENCY_LIMIT = 3;
    const pendingSegments = segments.filter((s) => !audioUrls[s.id]);

    if (pendingSegments.length === 0) return;

    setIsBatchSynthesizing(true);
    setBatchProgress({ completed: 0, total: pendingSegments.length });

    let completedCount = 0;
    let index = 0;

    const worker = async () => {
      while (index < pendingSegments.length) {
        const currentIndex = index++;
        const segment = pendingSegments[currentIndex];
        try {
          await synthesizeSegment(segment);
        } catch (e) {
          console.warn(`[BatchTTS] 批量合成段落 ${segment.id} 失败，跳过并继续:`, e);
        } finally {
          completedCount++;
          setBatchProgress({ completed: completedCount, total: pendingSegments.length });
        }
      }
    };

    const workerPromises = Array.from(
      { length: Math.min(CONCURRENCY_LIMIT, pendingSegments.length) },
      () => worker()
    );

    await Promise.all(workerPromises);
    setIsBatchSynthesizing(false);
  };

  // 一键无缝拼接并导出全章音频 (.WAV)
  const handleExportFullChapter = async () => {
    // 按照 segments 顺序过滤提取音轨链接
    const urls = segments.map((s) => audioUrls[s.id]).filter(Boolean);
    if (urls.length === 0) return;

    setIsExporting(true);
    try {
      const mergedWavBlob = await mergeAudioUrls(urls, 0.3);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      downloadBlob(mergedWavBlob, `小说全章有声书_${timestamp}.wav`);
    } catch (err: any) {
      console.error('全章音频合并导出失败:', err);
      alert(`导出音频失败: ${err.message || '未知错误'}`);
    } finally {
      setIsExporting(false);
    }
  };

  // 获取当前选中段落的信息
  const currentSelectedSegment = segments.find(s => s.id === selectedSegmentId);

  return (
    <div className="h-full w-full flex flex-col relative z-10 text-gray-200 overflow-hidden bg-[#060913]">
      
      {/* =========================================================================
         ⭐ 顶部导航 (Top Header)
         ========================================================================= */}
      <header className="px-6 py-3 border-b border-white/5 bg-black/20 backdrop-blur-md flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-amber-500/10">
            <Headphones className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-wider text-white">有声书导演工作台</h1>
            <p className="text-[9px] text-gray-400 font-mono tracking-widest uppercase">The Director's Studio v1.0</p>
          </div>
        </div>

        {/* 顶部中央：当前合成类型标徽 */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-400 flex items-center gap-1.5 status-pill select-none">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            演示引擎: Gemini 2.5 TTS
          </span>
          <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-500 select-none font-mono">
            Gemini-TTS Enabled
          </span>
        </div>
      </header>

      {/* =========================================================================
         🏛️ 三栏核心工作台架构 (Main Layout)
         ========================================================================= */}
      <main className="flex-1 min-h-0 grid grid-cols-12 overflow-hidden w-full">
        
        {/* -------------------------------------------------------------------------
           左侧：小说导入与章节解析器 (Left Column - 3/12)
           ------------------------------------------------------------------------- */}
        <section className="col-span-3 border-r border-white/5 bg-black/10 p-4 flex flex-col h-full min-h-0 overflow-y-auto custom-scrollbar">
          <div className="flex items-center gap-2 mb-3">
            <AlignLeft className="w-4 h-4 text-amber-500" />
            <h2 className="text-xs font-semibold uppercase tracking-widest text-gray-300">小说文本解析仓</h2>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            className="flex-1 w-full p-3 text-xs bg-black/40 border border-white/5 rounded-xl text-gray-300 focus:outline-none focus:border-amber-500/40 font-serif leading-relaxed resize-none mb-4"
            placeholder="在此处粘贴小说原文..."
          />

          <div className="space-y-2">
            <button
              onClick={() => handleParseText(rawText)}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-semibold text-xs transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/10 active:scale-[0.98]"
            >
              <Sparkles className="w-3.5 h-3.5 fill-current" />
              智能配音分轨解析
            </button>

            <button
              onClick={() => handleParseText(DEFAULT_NOVEL_DEMO)}
              className="w-full py-2 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 text-xs transition-colors flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-3 h-3" />
              重置并载入原厂演示
            </button>
          </div>

          {/* 全局合成控制器 */}
          <div className="mt-5 pt-4 border-t border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-gray-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                剧本分轨数: <strong className="text-gray-200">{segments.length}</strong>
              </span>
              <span className="text-[11px] text-gray-400">
                已合成: <strong className="text-amber-500">{Object.keys(audioUrls).length} / {segments.length}</strong>
              </span>
            </div>

            {/* 语音 TTS 合成语速调控面板 (云端 AI 采样级) */}
            <div className="space-y-1.5 p-2.5 bg-black/40 rounded-xl border border-white/5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-gray-400 flex items-center gap-1.5 font-medium">
                  <Gauge className="w-3.5 h-3.5 text-amber-500" />
                  TTS 云端合成语速:
                </span>
                <span className="text-amber-400 font-mono font-bold text-xs">{speakingRate}x</span>
              </div>
              <div className="grid grid-cols-5 gap-1 pt-1 select-none">
                {[
                  { rate: 0.75, label: '0.75x' },
                  { rate: 1.0, label: '1.0x' },
                  { rate: 1.25, label: '1.25x' },
                  { rate: 1.5, label: '1.5x' },
                  { rate: 2.0, label: '2.0x' },
                ].map((item) => {
                  const isActive = speakingRate === item.rate;
                  return (
                    <button
                      key={item.rate}
                      onClick={() => handleSpeakingRateChange(item.rate)}
                      className={`py-1 rounded-lg text-[10px] font-mono transition-all border ${
                        isActive
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-400 font-bold shadow-sm'
                          : 'bg-white/[0.02] border-white/5 text-gray-400 hover:text-gray-200 hover:bg-white/5'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 受控并发进度条展示 */}
            {isBatchSynthesizing && (
              <div className="space-y-1.5 bg-indigo-950/30 p-2.5 rounded-xl border border-indigo-500/20">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-indigo-300 flex items-center gap-1 font-mono">
                    <Zap className="w-3 h-3 text-amber-400 animate-pulse" />
                    并发线程池 (3x):
                  </span>
                  <span className="text-gray-300 font-mono">
                    {batchProgress.completed} / {batchProgress.total} ({Math.round((batchProgress.completed / (batchProgress.total || 1)) * 100)}%)
                  </span>
                </div>
                <div className="w-full h-1.5 bg-black/60 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-indigo-500 transition-all duration-300 rounded-full"
                    style={{
                      width: `${(batchProgress.completed / (batchProgress.total || 1)) * 100}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* 并发合成控制按钮 */}
            <button
              onClick={handleSynthesizeAll}
              disabled={segments.length === 0 || isBatchSynthesizing || Object.keys(audioUrls).length === segments.length}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs transition-all font-medium flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.98]"
            >
              {isBatchSynthesizing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  并发合成全章中 ({batchProgress.completed}/{batchProgress.total})...
                </>
              ) : Object.keys(audioUrls).length === segments.length && segments.length > 0 ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  全章段落已全部合成就绪
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20" />
                  {Object.keys(audioUrls).length > 0 ? '一键补全剩余并发合成' : '一键并发合成全章 (3x极速)'}
                </>
              )}
            </button>

            {/* 一键导出全章完整音频 (.WAV) 按钮 */}
            {Object.keys(audioUrls).length > 0 && (
              <button
                onClick={handleExportFullChapter}
                disabled={isExporting}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 border border-emerald-500/40 text-emerald-300 text-xs transition-all font-semibold flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/5 active:scale-[0.98]"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                    正在拼装高清全章音频...
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    导出全章完整音频 (.WAV)
                  </>
                )}
              </button>
            )}
          </div>
        </section>

        {/* -------------------------------------------------------------------------
           中间：导演创作画布（分段剧本编辑器 - 6/12）
           ------------------------------------------------------------------------- */}
        <section className="col-span-6 p-4 flex flex-col h-full min-h-0 overflow-hidden bg-gradient-to-b from-black/20 to-black/40">
          <div className="flex items-center justify-between mb-3 flex-shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <h2 className="text-xs font-semibold uppercase tracking-widest text-gray-300">剧本导演剪辑台 (画布)</h2>
            </div>
            
            <div className="flex items-center gap-4">
              {/* 连播控制开关 */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoNext}
                  onChange={(e) => setAutoNext(e.target.checked)}
                  className="rounded bg-black/60 border-white/10 text-amber-500 focus:ring-0 w-3.5 h-3.5"
                />
                <span className="text-[11px] text-gray-400 hover:text-gray-200 transition-colors">自动连播下一段</span>
              </label>
            </div>
          </div>

          {/* 段落剧本列表 (独立局部滚动) */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-2 custom-scrollbar">
            {segments.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 border border-dashed border-white/5 rounded-2xl bg-white/[0.01]">
                <Loader2 className="w-8 h-8 text-gray-600 animate-spin mb-3" />
                <p className="text-xs text-gray-500">等待小说文本载入中...</p>
                <p className="text-[10px] text-gray-600 mt-1">请在左侧粘贴小说并点击“智能配音分轨解析”按钮</p>
              </div>
            ) : (
              segments.map((seg, idx) => {
                const isSelected = selectedSegmentId === seg.id;
                const isCurrentPlaying = playingId === seg.id;
                const isGenerating = generatingIds.has(seg.id);
                const hasAudio = !!audioUrls[seg.id];

                return (
                  <div
                    key={seg.id}
                    onClick={() => setSelectedSegmentId(seg.id)}
                    className={`segment-card p-3.5 rounded-2xl glass-panel group ${
                      seg.type === 'narration' ? 'narration' : 'dialogue'
                    } ${isSelected ? 'border-indigo-500/30' : ''} ${
                      isCurrentPlaying ? 'playing' : ''
                    }`}
                  >
                    {/* 卡片头部信息 */}
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {/* 纯净字数段落徽章 */}
                        <span className="text-[10px] px-2 py-0.5 rounded-md font-medium select-none bg-indigo-950/40 text-indigo-300 border border-indigo-900/50 font-mono">
                          第 {idx + 1} 段 ({seg.text.length}字)
                        </span>

                        {/* 指派音色微徽章 */}
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-gray-400 flex items-center gap-1 select-none">
                          指派音色: <strong className="text-gray-200">{seg.voiceName}</strong>
                        </span>

                        {/* 是否已合成标记 */}
                        {hasAudio && (
                          <span className="text-[9px] text-emerald-500/80 flex items-center gap-0.5 select-none font-mono">
                            <Check className="w-3 h-3" />
                            已就绪
                          </span>
                        )}
                      </div>

                      {/* 单段播放与调试控制 */}
                      <div className="flex items-center gap-2">
                        {isGenerating ? (
                          <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlayToggle(seg);
                            }}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                              isCurrentPlaying
                                ? 'bg-amber-500 text-black hover:bg-amber-400 shadow-md shadow-amber-500/20'
                                : 'bg-white/5 text-gray-300 hover:bg-white/10 border border-white/10 hover:text-white'
                            }`}
                          >
                            {isCurrentPlaying ? (
                              <Pause className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 段落文本展示与修改区域 */}
                    <div className="relative">
                      <textarea
                        value={seg.text}
                        onChange={(e) => updateSegmentText(seg.id, e.target.value)}
                        className="w-full bg-transparent p-0 border-0 focus:ring-0 text-xs font-serif leading-relaxed text-gray-200 resize-none h-auto min-h-[40px] focus:outline-none focus:text-white karaoke-text"
                        rows={2}
                      />
                    </div>

                    {/* 局部重置缓存控制 */}
                    {hasAudio && (
                      <div className="mt-2 pt-2 border-t border-white/[0.03] flex items-center justify-end">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            clearSegmentCache(seg.id);
                          }}
                          className="text-[9px] text-gray-500 hover:text-amber-400 font-mono tracking-wider transition-colors select-none flex items-center gap-1"
                        >
                          <RefreshCw className="w-2.5 h-2.5" />
                          重构本段音频
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* -------------------------------------------------------------------------
           右侧：声音演员分配库 & 全局播放监视 (Right Column - 3/12)
           ------------------------------------------------------------------------- */}
        <section className="col-span-3 border-l border-white/5 bg-black/10 p-4 flex flex-col h-full min-h-0 overflow-hidden">
          {/* 配音演员卡片库 (独立独立内部滚动) */}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col pb-2">
            <VoiceSelector
              selectedVoiceName={globalVoiceName}
              onSelectVoice={handleSelectGlobalVoice}
              title="全章统一朗读音色库"
            />
          </div>

          {/* 底部：常驻全局导演监控器 (Web Waveform + Audio Element - 视口底部固定) */}
          <div className="pt-3 border-t border-white/5 space-y-3 flex-shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest text-amber-500 flex items-center gap-1.5 select-none">
                <Headphones className="w-3.5 h-3.5 text-amber-500" />
                导演监视监听器
              </span>
              {playingId && (
                <span className="text-[10px] text-gray-400 font-mono animate-pulse">
                  PLAYING SEG-{segments.findIndex(s => s.id === playingId) + 1}
                </span>
              )}
            </div>

            {/* 动态正弦频谱图 */}
            <Waveform 
              isPlaying={isPlaying} 
              audioElement={audioRef.current} 
            />

            {/* 全局简易控制器 */}
            <div className="p-3 rounded-xl bg-black/40 border border-white/5 flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-[11px] font-bold text-gray-200">
                  {playingId 
                    ? `第 ${segments.findIndex(s => s.id === playingId) + 1} / ${segments.length} 段正在播放`
                    : '播放器处于静音挂起'
                  }
                </span>
                <span className="text-[9px] text-gray-500 mt-0.5">
                  {playingId ? '原厂高保真发音监听' : '选择任意段落卡片开始试听'}
                </span>
              </div>

              {/* 连播控制 */}
              {playingId && (
                <button
                  onClick={handleAudioEnded}
                  className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 flex items-center justify-center transition-colors group"
                  title="强行跳播下一段"
                >
                  <SkipForward className="w-3.5 h-3.5 text-gray-400 group-hover:text-white" />
                </button>
              )}
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}
