'use client';

import React, { useState, useRef } from 'react';
import { Play, Pause, User, Music, HelpCircle } from 'lucide-react';
import { MOCK_VOICES } from '@/lib/tts-helper';

export interface VoiceOption {
  name: string;
  gender: '男' | '女';
  desc: string;
  avatarColor: string;
  languageCode: string;
  modelName: string;
}

export const AVAILABLE_VOICES: VoiceOption[] = [
  {
    name: 'Achird',
    gender: '男',
    desc: '经典旁白・稳重磁性男中音',
    avatarColor: 'from-indigo-600 to-blue-500',
    languageCode: 'en-US',
    modelName: 'gemini-2.5-pro-tts',
  },
  {
    name: 'Aoede',
    gender: '女',
    desc: '柔美甜雅・清纯少女声线',
    avatarColor: 'from-pink-500 to-rose-400',
    languageCode: 'en-US',
    modelName: 'gemini-2.5-pro-tts',
  },
  {
    name: 'Fenrir',
    gender: '男',
    desc: '阳光俊朗・温润青年男声',
    avatarColor: 'from-amber-500 to-orange-400',
    languageCode: 'en-US',
    modelName: 'gemini-2.5-pro-tts',
  },
  {
    name: 'Callirrhoe',
    gender: '女',
    desc: '活泼俏皮・情感饱满女中音',
    avatarColor: 'from-purple-500 to-indigo-400',
    languageCode: 'en-US',
    modelName: 'gemini-2.5-pro-tts',
  },
  {
    name: 'Charon',
    gender: '男',
    desc: '沉稳冷峻・磁性中年大叔音',
    avatarColor: 'from-teal-600 to-emerald-500',
    languageCode: 'en-US',
    modelName: 'gemini-2.5-pro-tts',
  },
  {
    name: 'Kore',
    gender: '女',
    desc: '清脆温柔・知性电台女声',
    avatarColor: 'from-cyan-500 to-sky-400',
    languageCode: 'en-US',
    modelName: 'gemini-2.5-flash-tts',
  },
];

interface VoiceSelectorProps {
  selectedVoiceName: string;
  onSelectVoice: (voice: VoiceOption) => void;
  title?: string;
}

export default function VoiceSelector({ selectedVoiceName, onSelectVoice, title = '配音演员库 (Chirp 3 HD)' }: VoiceSelectorProps) {
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const togglePlayDemo = (voiceName: string, e: React.MouseEvent) => {
    e.stopPropagation(); // 阻止卡片选中的冒泡事件

    if (playingVoice === voiceName) {
      // 正在播放，执行暂停
      audioRef.current?.pause();
      setPlayingVoice(null);
    } else {
      // 停止上一首
      if (audioRef.current) {
        audioRef.current.pause();
      }

      const url = MOCK_VOICES[voiceName];
      const audio = new Audio(url);
      audioRef.current = audio;
      
      setPlayingVoice(voiceName);
      audio.play().catch((err) => {
        console.error('播放演示音频失败，可能由于浏览器安全限制，请点击重试:', err);
        setPlayingVoice(null);
      });

      audio.onended = () => {
        setPlayingVoice(null);
      };
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 mb-4 border-b border-white/10">
        <h3 className="text-sm font-semibold tracking-wider uppercase text-amber-500/90 flex items-center gap-2">
          <Music className="w-4 h-4" />
          {title}
        </h3>
        <div className="group relative">
          <HelpCircle className="w-4 h-4 text-gray-500 cursor-help hover:text-gray-300 transition-colors" />
          <div className="absolute right-0 top-6 w-48 p-2 rounded-lg bg-[#0d1326] border border-white/10 text-[10px] text-gray-400 opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
            点击卡片指定给选中的段落；点击绿/粉头像上的播放按钮即可实时试听原厂高保真声线样本。
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
        {AVAILABLE_VOICES.map((voice) => {
          const isSelected = selectedVoiceName === voice.name;
          const isCurrentDemoPlaying = playingVoice === voice.name;

          return (
            <div
              key={voice.name}
              onClick={() => onSelectVoice(voice)}
              className={`group flex items-center justify-between p-3 rounded-xl cursor-pointer border transition-all duration-300 ${
                isSelected
                  ? 'bg-gradient-to-r from-amber-500/10 to-indigo-600/10 border-amber-500/40 shadow-lg shadow-amber-500/5'
                  : 'bg-white/[0.02] border-white/[0.04] hover:bg-white/[0.05] hover:border-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                {/* 渐变色头像，悬浮展现播放按钮 */}
                <div className="relative">
                  <div
                    onClick={(e) => togglePlayDemo(voice.name, e)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center bg-gradient-to-tr ${voice.avatarColor} text-white font-bold text-sm shadow-md transition-transform duration-300 hover:scale-105 select-none`}
                  >
                    {isCurrentDemoPlaying ? (
                      <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center">
                        <Pause className="w-4 h-4 text-amber-400 animate-pulse" />
                      </div>
                    ) : (
                      <span className="group-hover:opacity-0 transition-opacity duration-200">
                        {voice.name[0]}
                      </span>
                    )}
                    {/* 悬停隐藏首字母，展示播放按钮 */}
                    <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      {isCurrentDemoPlaying ? (
                        <Pause className="w-4 h-4 text-white" />
                      ) : (
                        <Play className="w-4 h-4 fill-current text-white" />
                      )}
                    </div>
                  </div>
                  {/* 小圆点表示性别 */}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border border-[#060913] flex items-center justify-center text-[8px] font-bold text-white ${
                      voice.gender === '男' ? 'bg-blue-500' : 'bg-pink-500'
                    }`}
                  >
                    {voice.gender}
                  </span>
                </div>

                <div className="flex flex-col">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-sm tracking-wide text-gray-200">
                      {voice.name}
                    </span>
                    <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-white/5 border border-white/10 text-gray-400 font-mono">
                      {voice.modelName.includes('pro') ? 'PRO' : 'FLASH'}
                    </span>
                  </div>
                  <span className="text-[11px] text-gray-400 mt-0.5 group-hover:text-gray-300 transition-colors">
                    {voice.desc}
                  </span>
                </div>
              </div>

              {/* 激活状态标志 */}
              <div className="flex items-center">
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
      
      {/* 底部小提示 */}
      <div className="mt-4 p-3 rounded-xl bg-white/[0.01] border border-white/[0.04] text-[10px] text-gray-500 flex items-center gap-2">
        <User className="w-3.5 h-3.5 text-amber-500/70" />
        <span>已指派的音色在合成时支持跨段落缓存</span>
      </div>
    </div>
  );
}
