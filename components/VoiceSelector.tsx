'use client';

import React, { useState, useRef } from 'react';
import { Play, Pause, User, Music, HelpCircle, Layers, Sparkles, Sliders } from 'lucide-react';
import { MOCK_VOICES } from '@/lib/tts-helper';

export interface VoiceOption {
  name: string;
  gender: '男' | '女';
  desc: string;
  avatarColor: string;
  languageCode: string;
  modelName: string;
  category: 'pro' | 'flash' | 'chirp';
  tag: string;
}

export const AVAILABLE_VOICES: VoiceOption[] = [
  // --- Gemini 2.5 Pro (戏剧表现流) ---
  {
    name: 'Achird',
    gender: '男',
    desc: '经典旁白・稳重磁性男中音',
    avatarColor: 'from-indigo-600 to-blue-500',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-pro-tts',
    category: 'pro',
    tag: '叙事旁白',
  },
  {
    name: 'Aoede',
    gender: '女',
    desc: '柔美甜雅・清纯女主少女声线',
    avatarColor: 'from-pink-500 to-rose-400',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-pro-tts',
    category: 'pro',
    tag: '主角少女',
  },
  {
    name: 'Fenrir',
    gender: '男',
    desc: '阳光俊朗・温润男主青年音',
    avatarColor: 'from-amber-500 to-orange-400',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-pro-tts',
    category: 'pro',
    tag: '热血青年',
  },
  {
    name: 'Callirrhoe',
    gender: '女',
    desc: '活泼俏皮・情感饱满女中音',
    avatarColor: 'from-purple-500 to-indigo-400',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-pro-tts',
    category: 'pro',
    tag: '情感对话',
  },
  {
    name: 'Charon',
    gender: '男',
    desc: '沉稳冷峻・磁性中年大叔音',
    avatarColor: 'from-teal-600 to-emerald-500',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-pro-tts',
    category: 'pro',
    tag: '沉稳大叔',
  },
  {
    name: 'Puck',
    gender: '男',
    desc: '灵动诙谐・热血正太少年音',
    avatarColor: 'from-blue-500 to-cyan-400',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-pro-tts',
    category: 'pro',
    tag: '少年正太',
  },
  {
    name: 'Leda',
    gender: '女',
    desc: '优雅高冷 · 霸气御姐/女王音',
    avatarColor: 'from-rose-600 to-pink-600',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-pro-tts',
    category: 'pro',
    tag: '高冷御姐',
  },
  {
    name: 'Orpheus',
    gender: '男',
    desc: '睿智沧桑 · 智者老者/叙事长者',
    avatarColor: 'from-amber-700 to-stone-600',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-pro-tts',
    category: 'pro',
    tag: '沧桑老者',
  },

  // --- Gemini 2.5 Flash (极速高吞吐) ---
  {
    name: 'Kore',
    gender: '女',
    desc: '清脆温柔・知性电台女声',
    avatarColor: 'from-cyan-500 to-sky-400',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-flash-tts',
    category: 'flash',
    tag: '电台知性',
  },
  {
    name: 'Despina',
    gender: '女',
    desc: '软萌娇滴 · 可爱甜妹萝莉音',
    avatarColor: 'from-pink-400 to-fuchsia-400',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-flash-tts',
    category: 'flash',
    tag: '甜妹萝莉',
  },
  {
    name: 'Enceladus',
    gender: '男',
    desc: '威严冷酷 · 霸道总裁/冷面刀客',
    avatarColor: 'from-slate-700 to-zinc-600',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-flash-tts',
    category: 'flash',
    tag: '霸道总裁',
  },
  {
    name: 'Triton',
    gender: '男',
    desc: '轻松风趣 · 幽默配角/搞笑搭档',
    avatarColor: 'from-emerald-500 to-teal-400',
    languageCode: 'cmn-CN',
    modelName: 'gemini-2.5-flash-tts',
    category: 'flash',
    tag: '幽默配角',
  },

  // --- Chirp 3 HD (超高保真) ---
  {
    name: 'Pandora',
    gender: '女',
    desc: '沉浸深情 · 纪录片解说女声',
    avatarColor: 'from-violet-600 to-purple-600',
    languageCode: 'cmn-CN',
    modelName: 'chirp-3-hd',
    category: 'chirp',
    tag: '纪录片解说',
  },
  {
    name: 'Hyperion',
    gender: '男',
    desc: '磅礴大气 · 史诗预告片男音',
    avatarColor: 'from-red-600 to-amber-600',
    languageCode: 'cmn-CN',
    modelName: 'chirp-3-hd',
    category: 'chirp',
    tag: '史诗预告',
  },
];

interface VoiceSelectorProps {
  selectedVoiceName: string;
  onSelectVoice: (voice: VoiceOption) => void;
  title?: string;
}

export default function VoiceSelector({ selectedVoiceName, onSelectVoice, title = '配音演员库' }: VoiceSelectorProps) {
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const [modelTab, setModelTab] = useState<'all' | 'pro' | 'flash' | 'chirp'>('all');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const togglePlayDemo = (voiceName: string, e: React.MouseEvent) => {
    e.stopPropagation(); // 阻止卡片选中的冒泡事件

    if (playingVoice === voiceName) {
      audioRef.current?.pause();
      setPlayingVoice(null);
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
      }

      const url = MOCK_VOICES[voiceName] || MOCK_VOICES.Achird;
      const audio = new Audio(url);
      audioRef.current = audio;
      
      setPlayingVoice(voiceName);
      audio.play().catch((err) => {
        console.error('试听播放失败:', err);
        setPlayingVoice(null);
      });

      audio.onended = () => {
        setPlayingVoice(null);
      };
    }
  };

  // 根据模型分类 Tab 过滤列表
  const filteredVoices = AVAILABLE_VOICES.filter((voice) => {
    if (modelTab === 'all') return true;
    return voice.category === modelTab;
  });

  return (
    <div className="flex flex-col h-full">
      {/* 头部标题与帮助 */}
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-white/10">
        <h3 className="text-xs font-semibold tracking-wider uppercase text-amber-500 flex items-center gap-1.5 select-none">
          <Music className="w-3.5 h-3.5" />
          {title} <span className="text-[10px] text-gray-500 font-mono">({AVAILABLE_VOICES.length})</span>
        </h3>
        <div className="group relative">
          <HelpCircle className="w-3.5 h-3.5 text-gray-500 cursor-help hover:text-gray-300 transition-colors" />
          <div className="absolute right-0 top-6 w-52 p-2.5 rounded-xl bg-[#0d1326] border border-white/10 text-[10px] text-gray-400 opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-xl leading-relaxed">
            支持按 TTS 引擎模型切换声线分类。点击卡片可将对应音色指定给选中的剧本卡片；点击头像播放按钮可现场试听声音声线。
          </div>
        </div>
      </div>

      {/* 模型 Tab 过滤器 */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-black/40 border border-white/5 rounded-xl mb-3 select-none">
        {[
          { key: 'all', label: '全部', count: AVAILABLE_VOICES.length },
          { key: 'pro', label: 'Pro戏剧', count: AVAILABLE_VOICES.filter(v => v.category === 'pro').length },
          { key: 'flash', label: 'Flash极速', count: AVAILABLE_VOICES.filter(v => v.category === 'flash').length },
          { key: 'chirp', label: 'Chirp 3', count: AVAILABLE_VOICES.filter(v => v.category === 'chirp').length },
        ].map((tab) => {
          const isActive = modelTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setModelTab(tab.key as any)}
              className={`py-1 px-1.5 rounded-lg text-[10px] font-medium transition-all flex items-center justify-center gap-1 ${
                isActive
                  ? 'bg-gradient-to-r from-amber-500/20 to-indigo-500/20 border border-amber-500/40 text-amber-400 shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
              }`}
            >
              <span>{tab.label}</span>
              <span className="text-[9px] opacity-60 font-mono">({tab.count})</span>
            </button>
          );
        })}
      </div>

      {/* 演员列表 */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
        {filteredVoices.map((voice) => {
          const isSelected = selectedVoiceName === voice.name;
          const isCurrentDemoPlaying = playingVoice === voice.name;

          return (
            <div
              key={voice.name}
              onClick={() => onSelectVoice(voice)}
              className={`group flex items-center justify-between p-2.5 rounded-xl cursor-pointer border transition-all duration-300 ${
                isSelected
                  ? 'bg-gradient-to-r from-amber-500/10 to-indigo-600/10 border-amber-500/40 shadow-lg shadow-amber-500/5'
                  : 'bg-white/[0.02] border-white/[0.04] hover:bg-white/[0.05] hover:border-white/10'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {/* 渐变色头像，悬浮展现播放按钮 */}
                <div className="relative flex-shrink-0">
                  <div
                    onClick={(e) => togglePlayDemo(voice.name, e)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center bg-gradient-to-tr ${voice.avatarColor} text-white font-bold text-xs shadow-md transition-transform duration-300 hover:scale-105 select-none`}
                  >
                    {isCurrentDemoPlaying ? (
                      <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center">
                        <Pause className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                      </div>
                    ) : (
                      <span className="group-hover:opacity-0 transition-opacity duration-200">
                        {voice.name[0]}
                      </span>
                    )}
                    <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      {isCurrentDemoPlaying ? (
                        <Pause className="w-3.5 h-3.5 text-white" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current text-white ml-0.5" />
                      )}
                    </div>
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border border-[#060913] flex items-center justify-center text-[7px] font-bold text-white ${
                      voice.gender === '男' ? 'bg-blue-500' : 'bg-pink-500'
                    }`}
                  >
                    {voice.gender}
                  </span>
                </div>

                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-xs text-gray-200 truncate">
                      {voice.name}
                    </span>
                    {/* 模型 Tag */}
                    <span className={`text-[8px] px-1.5 py-0.2 rounded-md font-mono border ${
                      voice.category === 'pro'
                        ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                        : voice.category === 'flash'
                        ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400'
                        : 'bg-purple-500/10 border-purple-500/20 text-purple-400'
                    }`}>
                      {voice.tag}
                    </span>
                  </div>
                  <span className="text-[10px] text-gray-400 truncate mt-0.5 group-hover:text-gray-300 transition-colors">
                    {voice.desc}
                  </span>
                </div>
              </div>

              {/* 激活状态标志 */}
              <div className="flex items-center ml-2 flex-shrink-0">
                {isSelected ? (
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-md shadow-amber-500/50 animate-pulse" />
                ) : (
                  <div className="w-2 h-2 rounded-full bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                )}
              </div>
            </div>
          );
        })}
      </div>
      
      {/* 底部提示 */}
      <div className="mt-3 p-2.5 rounded-xl bg-white/[0.01] border border-white/[0.04] text-[10px] text-gray-500 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <User className="w-3 h-3 text-amber-500/70" />
          <span>选定角色的音色享有时效缓存</span>
        </span>
        <span className="font-mono text-gray-400">{filteredVoices.length} 个解说演员</span>
      </div>
    </div>
  );
}
