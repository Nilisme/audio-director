'use client';

import React, { useEffect, useRef } from 'react';

interface WaveformProps {
  isPlaying: boolean;
  audioElement?: HTMLAudioElement | null;
}

export default function Waveform({ isPlaying, audioElement }: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  
  // 模拟正弦波的当前相位和强度
  const phaseRef = useRef<number>(0);
  const currentAmplitudeRef = useRef<number>(0); // 用于平滑淡入淡出

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 处理 Retina 屏高清缩放
    const resizeCanvas = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // =========================================================================
    // 🎙️ 真实 Web Audio API Analyzer 初始化逻辑
    // =========================================================================
    const setupRealAnalyzer = () => {
      if (!audioElement || analyserRef.current) return;

      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) return;

        const audioCtx = new AudioContextClass();
        audioCtxRef.current = audioCtx;

        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        analyserRef.current = analyser;

        const source = audioCtx.createMediaElementSource(audioElement);
        audioSourceRef.current = source;

        // 连接链路：Source -> Analyser -> Destination
        source.connect(analyser);
        analyser.connect(audioCtx.destination);
      } catch (err) {
        console.warn('[Waveform] Failed to initialize Web Audio Analyser (expected if already connected):', err);
      }
    };

    if (isPlaying && audioElement) {
      setupRealAnalyzer();
      // 激活 AudioContext
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume();
      }
    }

    // =========================================================================
    // 🎨 双工流体渲染引擎 (正弦物理模拟 + 真实频谱融合)
    // =========================================================================
    const bufferLength = analyserRef.current ? analyserRef.current.frequencyBinCount : 64;
    const dataArray = new Uint8Array(bufferLength);

    const render = () => {
      const width = canvas.width / (window.devicePixelRatio || 1);
      const height = canvas.height / (window.devicePixelRatio || 1);
      const centerY = height / 2;

      ctx.clearRect(0, 0, width, height);

      // 1. 振幅物理淡入淡出插值，创造丝滑的开启与静止过渡
      const targetAmplitude = isPlaying ? 1.0 : 0.0;
      currentAmplitudeRef.current += (targetAmplitude - currentAmplitudeRef.current) * 0.08;

      // 2. 获取真实音频频谱，如果未配置则降级为纯模拟
      let audioPower = 0;
      if (isPlaying && analyserRef.current) {
        analyserRef.current.getByteFrequencyData(dataArray);
        // 计算中低频段的平均能量
        let sum = 0;
        const scanRange = Math.min(dataArray.length, 20);
        for (let i = 0; i < scanRange; i++) {
          sum += dataArray[i];
        }
        audioPower = sum / scanRange / 255; // 0.0 ~ 1.0
      }

      // 相位移动速度：随着音乐能量动态律动
      const speed = isPlaying ? (0.05 + audioPower * 0.08) : 0.01;
      phaseRef.current += speed;

      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';

      // 3. 渲染 3 条叠加的梦幻正弦丝带 (各带有不同相位、频率与渐变)
      const waves = [
        {
          amplitude: 15 + audioPower * 25,
          frequency: 0.012,
          phaseOffset: 0,
          color: 'rgba(124, 58, 237, 0.75)', // 极光紫
          blur: 15,
        },
        {
          amplitude: 10 + audioPower * 20,
          frequency: 0.018,
          phaseOffset: Math.PI / 3,
          color: 'rgba(16, 185, 129, 0.65)', // 翡翠绿
          blur: 10,
        },
        {
          amplitude: 6 + audioPower * 12,
          frequency: 0.024,
          phaseOffset: (Math.PI * 2) / 3,
          color: 'rgba(245, 158, 11, 0.55)', // 流沙金
          blur: 5,
        },
      ];

      waves.forEach((wave) => {
        ctx.save();
        ctx.strokeStyle = wave.color;
        
        // 加上微妙的高斯发光滤镜
        ctx.shadowBlur = wave.blur;
        ctx.shadowColor = wave.color;

        ctx.beginPath();

        for (let x = 0; x < width; x++) {
          // 在两端将振幅收窄到 0，使得波浪在左右边界自然聚集成一条直线，极具设计美感
          const edgeDecay = Math.sin((x / width) * Math.PI);
          
          const y =
            centerY +
            Math.sin(x * wave.frequency + phaseRef.current + wave.phaseOffset) *
              wave.amplitude *
              edgeDecay *
              currentAmplitudeRef.current;

          if (x === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }

        ctx.stroke();
        ctx.restore();
      });

      // 4. 绘制贯穿中央的安静微光底线
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.moveTo(0, centerY);
      ctx.lineTo(width, centerY);
      ctx.stroke();

      animationRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isPlaying, audioElement]);

  return (
    <div className="relative w-full h-24 rounded-2xl bg-black/40 border border-white/5 overflow-hidden flex items-center justify-center">
      <div className="absolute top-2 left-3 flex items-center gap-1.5 select-none">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
        <span className="text-[9px] font-mono tracking-widest text-amber-500/70 uppercase">
          Studio monitor
        </span>
      </div>
      <canvas ref={canvasRef} className="w-full h-full cursor-pointer" />
    </div>
  );
}
