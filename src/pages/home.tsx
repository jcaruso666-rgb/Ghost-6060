import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, Radio, Activity, Save, Settings, FileText, RotateCcw, Shuffle, Zap, Crown, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/use-auth';
import { useSubscription } from '@/hooks/use-subscription';
import { Paywall } from '@/components/paywall';

type ScanMode = 'sweep' | 'burst' | 'reverse' | 'random';
type NoiseType = 'static' | 'brown' | 'pink';
type SweepSpeed = 'slow' | 'medium' | 'fast' | 'ultra';
type VisualTheme = 'purple' | 'cyan' | 'green' | 'red';

interface SessionLog {
  id: string;
  timestamp: number;
  note: string;
  frequency: number;
  emfLevel: number;
}

interface SessionHistory {
  id: string;
  startTime: number;
  endTime: number;
  duration: number;
  anomalies: number;
  emfSpikes: number;
  wordTriggers: number;
  logs: SessionLog[];
}

const WORD_BANK = [
  'yes', 'no', 'here', 'help', 'danger', 'leave', 'stay', 'stop', 'come', 'go',
  'behind', 'see', 'hear', 'watch', 'run', 'hide', 'dark', 'light', 'cold', 'death',
  'spirit', 'ghost', 'alive', 'dead', 'please', 'sorry', 'fear', 'pain', 'alone', 'lost'
];

const FM_MIN = 87.5;
const FM_MAX = 108.0;

export default function Home() {
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();
  const { subscription, isLoading: subLoading, hasAccess } = useSubscription();

  const [isScanning, setIsScanning] = useState(false);
  const [frequency, setFrequency] = useState(FM_MIN);
  const [scanMode, setScanMode] = useState<ScanMode>('sweep');
  const [sweepSpeed, setSweepSpeed] = useState<SweepSpeed>('medium');
  const [noiseType, setNoiseType] = useState<NoiseType>('static');
  const [volume, setVolume] = useState(0.5);
  const [wordTriggerFreq, setWordTriggerFreq] = useState(0.5);
  const [visualTheme, setVisualTheme] = useState<VisualTheme>('purple');
  const [emfLevel, setEmfLevel] = useState(0);
  const [sessionTime, setSessionTime] = useState(0);
  const [sessionStats, setSessionStats] = useState({ anomalies: 0, emfSpikes: 0, wordTriggers: 0 });
  const [sessionLogs, setSessionLogs] = useState<SessionLog[]>([]);
  const [sessionHistory, setSessionHistory] = useState<SessionHistory[]>([]);
  const [lastWord, setLastWord] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [logNote, setLogNote] = useState('');
  const [showLogDialog, setShowLogDialog] = useState(false);
  const [waveformData, setWaveformData] = useState<number[]>(new Array(50).fill(0));

  const audioContextRef = useRef<AudioContext | null>(null);
  const noiseNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const sessionStartRef = useRef<number | null>(null);

  const themeColors = {
    purple: { primary: 'rgb(168, 85, 247)', secondary: 'rgb(126, 34, 206)', glow: 'rgba(168, 85, 247, 0.5)' },
    cyan: { primary: 'rgb(34, 211, 238)', secondary: 'rgb(6, 182, 212)', glow: 'rgba(34, 211, 238, 0.5)' },
    green: { primary: 'rgb(34, 197, 94)', secondary: 'rgb(22, 163, 74)', glow: 'rgba(34, 197, 94, 0.5)' },
    red: { primary: 'rgb(239, 68, 68)', secondary: 'rgb(220, 38, 38)', glow: 'rgba(239, 68, 68, 0.5)' }
  };

  const currentTheme = themeColors[visualTheme];

  const getSpeeds = (speed: SweepSpeed) => {
    switch (speed) {
      case 'slow': return { step: 0.05, interval: 200 };
      case 'medium': return { step: 0.1, interval: 100 };
      case 'fast': return { step: 0.2, interval: 50 };
      case 'ultra': return { step: 0.5, interval: 25 };
    }
  };

  const createNoiseBuffer = useCallback((type: NoiseType, duration: number = 2) => {
    if (!audioContextRef.current) return null;
    
    const sampleRate = audioContextRef.current.sampleRate;
    const buffer = audioContextRef.current.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      switch (type) {
        case 'static':
          data[i] = Math.random() * 2 - 1;
          break;
        case 'brown':
          data[i] = (i > 0 ? data[i - 1] : 0) + (Math.random() * 2 - 1) * 0.02;
          data[i] = Math.max(-1, Math.min(1, data[i]));
          break;
        case 'pink':
          const white = Math.random() * 2 - 1;
          data[i] = (i > 0 ? data[i - 1] * 0.99 : 0) + white * 0.05;
          break;
      }
    }
    return buffer;
  }, []);

  const playNoise = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }

    if (noiseNodeRef.current) {
      noiseNodeRef.current.stop();
    }

    const buffer = createNoiseBuffer(noiseType);
    if (!buffer) return;

    const source = audioContextRef.current.createBufferSource();
    const gainNode = audioContextRef.current.createGain();
    
    source.buffer = buffer;
    source.loop = true;
    gainNode.gain.value = volume;
    
    source.connect(gainNode);
    gainNode.connect(audioContextRef.current.destination);
    
    source.start();
    
    noiseNodeRef.current = source;
    gainNodeRef.current = gainNode;
  }, [noiseType, volume, createNoiseBuffer]);

  const stopNoise = useCallback(() => {
    if (noiseNodeRef.current) {
      noiseNodeRef.current.stop();
      noiseNodeRef.current = null;
    }
  }, []);

  const triggerWord = useCallback(() => {
    const randomWord = WORD_BANK[Math.floor(Math.random() * WORD_BANK.length)];
    setLastWord(randomWord);
    setSessionStats(prev => ({ ...prev, wordTriggers: prev.wordTriggers + 1 }));
    
    setTimeout(() => setLastWord(null), 2000);
  }, []);

  const updateFrequency = useCallback(() => {
    const speeds = getSpeeds(sweepSpeed);
    
    setFrequency(prev => {
      let next = prev;
      
      switch (scanMode) {
        case 'sweep':
          next = prev + speeds.step;
          if (next > FM_MAX) next = FM_MIN;
          break;
        case 'reverse':
          next = prev - speeds.step;
          if (next < FM_MIN) next = FM_MAX;
          break;
        case 'burst':
          next = prev + speeds.step;
          if (next > FM_MAX) next = FM_MIN;
          break;
        case 'random':
          next = FM_MIN + Math.random() * (FM_MAX - FM_MIN);
          break;
      }
      
      return Number(next.toFixed(1));
    });

    if (Math.random() < wordTriggerFreq / 10) {
      triggerWord();
    }

    setWaveformData(prev => {
      const newData = [...prev.slice(1), Math.random() * 100];
      return newData;
    });
  }, [scanMode, sweepSpeed, wordTriggerFreq, triggerWord]);

  const simulateEMF = useCallback(() => {
    const baseLevel = Math.random() * 30;
    const spike = Math.random() > 0.95 ? Math.random() * 70 : 0;
    const newLevel = Math.min(100, baseLevel + spike);
    
    setEmfLevel(newLevel);
    
    if (newLevel > 70) {
      setSessionStats(prev => ({ ...prev, emfSpikes: prev.emfSpikes + 1 }));
    }
    
    if (newLevel > 60 || spike > 0) {
      setSessionStats(prev => ({ ...prev, anomalies: prev.anomalies + 1 }));
    }
  }, []);

  useEffect(() => {
    if (isScanning) {
      const speeds = getSpeeds(sweepSpeed);
      const interval = setInterval(() => {
        updateFrequency();
        simulateEMF();
      }, scanMode === 'burst' ? speeds.interval * 2 : speeds.interval);

      return () => clearInterval(interval);
    }
  }, [isScanning, updateFrequency, simulateEMF, scanMode, sweepSpeed]);

  useEffect(() => {
    if (isScanning) {
      playNoise();
      if (!sessionStartRef.current) {
        sessionStartRef.current = Date.now();
      }
      
      const timer = setInterval(() => {
        setSessionTime(prev => prev + 1);
      }, 1000);

      return () => {
        clearInterval(timer);
      };
    } else {
      stopNoise();
    }
  }, [isScanning, playNoise, stopNoise]);

  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = volume;
    }
  }, [volume]);

  useEffect(() => {
    const stored = localStorage.getItem('ghostbox-history');
    if (stored) {
      setSessionHistory(JSON.parse(stored));
    }
  }, []);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatFrequency = (freq: number) => {
    return `${freq.toFixed(1)} MHz`;
  };

  const handleStartStop = () => {
    if (isScanning) {
      if (sessionStartRef.current) {
        const session: SessionHistory = {
          id: Date.now().toString(),
          startTime: sessionStartRef.current,
          endTime: Date.now(),
          duration: sessionTime,
          anomalies: sessionStats.anomalies,
          emfSpikes: sessionStats.emfSpikes,
          wordTriggers: sessionStats.wordTriggers,
          logs: sessionLogs
        };
        
        const newHistory = [session, ...sessionHistory].slice(0, 50);
        setSessionHistory(newHistory);
        localStorage.setItem('ghostbox-history', JSON.stringify(newHistory));
        
        sessionStartRef.current = null;
        setSessionTime(0);
        setSessionStats({ anomalies: 0, emfSpikes: 0, wordTriggers: 0 });
        setSessionLogs([]);
      }
    }
    setIsScanning(!isScanning);
  };

  const handleLog = () => {
    if (!logNote.trim()) return;
    
    const log: SessionLog = {
      id: Date.now().toString(),
      timestamp: sessionTime,
      note: logNote,
      frequency,
      emfLevel
    };
    
    setSessionLogs([...sessionLogs, log]);
    setLogNote('');
    setShowLogDialog(false);
  };

  const getEMFColor = () => {
    if (emfLevel < 30) return 'rgb(34, 197, 94)';
    if (emfLevel < 70) return 'rgb(234, 179, 8)';
    return 'rgb(239, 68, 68)';
  };

  const getEMFLabel = () => {
    if (emfLevel < 30) return 'NORMAL';
    if (emfLevel < 70) return 'ELEVATED';
    return 'CRITICAL';
  };

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth/login');
    }
  }, [user, authLoading, navigate]);

  if (authLoading || subLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="space-y-4 text-center">
          <Skeleton className="h-12 w-48 mx-auto" />
          <Skeleton className="h-96 w-full max-w-4xl mx-auto" />
        </div>
      </div>
    );
  }

  if (!user) return null;

  if (!hasAccess) {
    return (
      <div className="min-h-screen w-full relative">
        <div className="absolute top-4 right-4 z-50">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/subscription')}
            className="gap-2"
          >
            <User className="h-4 w-4" />
            My Account
          </Button>
        </div>
        <Paywall 
          title="Unlock Ghost Box Pro"
          description="Subscribe to access all paranormal investigation features including RF scanning, EMF detection, and session recording"
        />
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen w-full relative overflow-hidden"
      style={{
        background: 'linear-gradient(to bottom, rgb(0, 0, 0), rgb(10, 10, 15))',
      }}
    >
      <div className="absolute top-4 right-4 z-50 flex gap-2">
        {subscription?.isLifetime && (
          <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20">
            <Crown className="h-3 w-3 mr-1" />
            Lifetime
          </Badge>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate('/subscription')}
          className="gap-2"
        >
          <User className="h-4 w-4" />
          My Account
        </Button>
      </div>
      <div 
        className="absolute inset-0 opacity-10"
        style={{
          backgroundImage: 'url(/paranormal-background-BajW3.png)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'blur(2px)'
        }}
      />
      
      <div className="relative z-10 container mx-auto px-4 py-8">
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-center gap-4 mb-8"
        >
          <img src="/ghost-box-logo-cigxm.png" alt="Ghost Box Pro" className="w-16 h-16" />
          <h1 
            className="text-5xl font-bold tracking-wider"
            style={{ color: currentTheme.primary, textShadow: `0 0 20px ${currentTheme.glow}` }}
          >
            GHOST BOX PRO
          </h1>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card className="bg-black/60 border-2 p-8 backdrop-blur-sm" style={{ borderColor: currentTheme.primary }}>
              <div className="text-center space-y-6">
                <motion.div
                  animate={{ 
                    boxShadow: isScanning 
                      ? `0 0 40px ${currentTheme.glow}, inset 0 0 20px ${currentTheme.glow}` 
                      : 'none'
                  }}
                  className="relative bg-black/80 rounded-lg p-8 border-2"
                  style={{ borderColor: currentTheme.secondary }}
                >
                  <div className="mb-4">
                    <div className="text-sm opacity-60 mb-2" style={{ color: currentTheme.primary }}>
                      FREQUENCY
                    </div>
                    <motion.div 
                      className="text-7xl font-mono font-bold tracking-wider"
                      animate={{ 
                        color: currentTheme.primary,
                        textShadow: isScanning ? `0 0 30px ${currentTheme.glow}` : 'none'
                      }}
                    >
                      {formatFrequency(frequency)}
                    </motion.div>
                  </div>

                  <div className="flex items-center gap-2 justify-center mb-4">
                    <Badge 
                      variant="outline" 
                      className="text-xs"
                      style={{ borderColor: currentTheme.primary, color: currentTheme.primary }}
                    >
                      {scanMode.toUpperCase()}
                    </Badge>
                    <Badge 
                      variant="outline" 
                      className="text-xs"
                      style={{ borderColor: currentTheme.primary, color: currentTheme.primary }}
                    >
                      {sweepSpeed.toUpperCase()}
                    </Badge>
                  </div>

                  <div className="h-32 relative overflow-hidden">
                    <svg width="100%" height="100%" className="absolute inset-0">
                      <defs>
                        <linearGradient id="waveGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" style={{ stopColor: currentTheme.primary, stopOpacity: 0.8 }} />
                          <stop offset="100%" style={{ stopColor: currentTheme.primary, stopOpacity: 0.1 }} />
                        </linearGradient>
                      </defs>
                      <motion.path
                        d={`M 0 64 ${waveformData.map((v, i) => `L ${(i / waveformData.length) * 100}% ${64 - v / 3}`).join(' ')}`}
                        fill="none"
                        stroke="url(#waveGradient)"
                        strokeWidth="2"
                        animate={{ opacity: isScanning ? 1 : 0.3 }}
                      />
                      {waveformData.map((v, i) => (
                        <motion.line
                          key={i}
                          x1={`${(i / waveformData.length) * 100}%`}
                          y1="64"
                          x2={`${(i / waveformData.length) * 100}%`}
                          y2={64 - v / 3}
                          stroke={currentTheme.primary}
                          strokeWidth="1"
                          opacity={isScanning ? 0.5 : 0.2}
                        />
                      ))}
                    </svg>
                  </div>

                  <AnimatePresence>
                    {lastWord && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        className="absolute inset-0 flex items-center justify-center pointer-events-none"
                      >
                        <div 
                          className="text-6xl font-bold px-8 py-4 rounded-lg border-4"
                          style={{ 
                            color: currentTheme.primary,
                            borderColor: currentTheme.primary,
                            background: 'rgba(0,0,0,0.9)',
                            boxShadow: `0 0 40px ${currentTheme.glow}`
                          }}
                        >
                          {lastWord.toUpperCase()}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>

                <div className="flex gap-4 justify-center flex-wrap">
                  <Button
                    size="lg"
                    onClick={handleStartStop}
                    className="text-lg px-8"
                    style={{
                      background: isScanning ? 'rgb(239, 68, 68)' : currentTheme.primary,
                      boxShadow: isScanning ? '0 0 20px rgba(239, 68, 68, 0.5)' : `0 0 20px ${currentTheme.glow}`
                    }}
                  >
                    {isScanning ? <Pause className="mr-2" /> : <Play className="mr-2" />}
                    {isScanning ? 'STOP' : 'START'} SESSION
                  </Button>

                  <Dialog open={showLogDialog} onOpenChange={setShowLogDialog}>
                    <DialogTrigger asChild>
                      <Button
                        size="lg"
                        variant="outline"
                        disabled={!isScanning}
                        style={{ borderColor: currentTheme.primary, color: currentTheme.primary }}
                      >
                        <FileText className="mr-2" />
                        LOG EVENT
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="bg-black/95 border-2" style={{ borderColor: currentTheme.primary }}>
                      <DialogHeader>
                        <DialogTitle style={{ color: currentTheme.primary }}>Log Event</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <div className="opacity-60">Time:</div>
                            <div style={{ color: currentTheme.primary }}>{formatTime(sessionTime)}</div>
                          </div>
                          <div>
                            <div className="opacity-60">Frequency:</div>
                            <div style={{ color: currentTheme.primary }}>{formatFrequency(frequency)}</div>
                          </div>
                          <div>
                            <div className="opacity-60">EMF Level:</div>
                            <div style={{ color: getEMFColor() }}>{emfLevel.toFixed(1)}</div>
                          </div>
                        </div>
                        <Textarea
                          placeholder="Enter your observations..."
                          value={logNote}
                          onChange={(e) => setLogNote(e.target.value)}
                          className="bg-black/60 border-2"
                          style={{ borderColor: currentTheme.secondary }}
                        />
                        <Button onClick={handleLog} style={{ background: currentTheme.primary }} className="w-full">
                          Save Log Entry
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <Select value={scanMode} onValueChange={(v) => setScanMode(v as ScanMode)}>
                    <SelectTrigger 
                      className="bg-black/60 border-2"
                      style={{ borderColor: currentTheme.secondary }}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-black border-2" style={{ borderColor: currentTheme.primary }}>
                      <SelectItem value="sweep">
                        <div className="flex items-center gap-2">
                          <Radio className="w-4 h-4" />
                          Sweep
                        </div>
                      </SelectItem>
                      <SelectItem value="burst">
                        <div className="flex items-center gap-2">
                          <Zap className="w-4 h-4" />
                          Burst
                        </div>
                      </SelectItem>
                      <SelectItem value="reverse">
                        <div className="flex items-center gap-2">
                          <RotateCcw className="w-4 h-4" />
                          Reverse
                        </div>
                      </SelectItem>
                      <SelectItem value="random">
                        <div className="flex items-center gap-2">
                          <Shuffle className="w-4 h-4" />
                          Random
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={sweepSpeed} onValueChange={(v) => setSweepSpeed(v as SweepSpeed)}>
                    <SelectTrigger 
                      className="bg-black/60 border-2"
                      style={{ borderColor: currentTheme.secondary }}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-black border-2" style={{ borderColor: currentTheme.primary }}>
                      <SelectItem value="slow">Slow</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="fast">Fast</SelectItem>
                      <SelectItem value="ultra">Ultra</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={noiseType} onValueChange={(v) => setNoiseType(v as NoiseType)}>
                    <SelectTrigger 
                      className="bg-black/60 border-2"
                      style={{ borderColor: currentTheme.secondary }}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-black border-2" style={{ borderColor: currentTheme.primary }}>
                      <SelectItem value="static">Static</SelectItem>
                      <SelectItem value="brown">Brown Noise</SelectItem>
                      <SelectItem value="pink">Pink Noise</SelectItem>
                    </SelectContent>
                  </Select>

                  <Dialog open={showSettings} onOpenChange={setShowSettings}>
                    <DialogTrigger asChild>
                      <Button
                        variant="outline"
                        className="w-full"
                        style={{ borderColor: currentTheme.primary, color: currentTheme.primary }}
                      >
                        <Settings className="mr-2" />
                        Settings
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="bg-black/95 border-2" style={{ borderColor: currentTheme.primary }}>
                      <DialogHeader>
                        <DialogTitle style={{ color: currentTheme.primary }}>Settings</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-6">
                        <div>
                          <label className="text-sm opacity-60 mb-2 block">Volume: {Math.round(volume * 100)}%</label>
                          <Slider
                            value={[volume]}
                            onValueChange={(v: number[]) => setVolume(v[0])}
                            min={0}
                            max={1}
                            step={0.01}
                            className="w-full"
                          />
                        </div>
                        <div>
                          <label className="text-sm opacity-60 mb-2 block">Word Trigger Frequency: {Math.round(wordTriggerFreq * 100)}%</label>
                          <Slider
                            value={[wordTriggerFreq]}
                            onValueChange={(v: number[]) => setWordTriggerFreq(v[0])}
                            min={0}
                            max={1}
                            step={0.1}
                            className="w-full"
                          />
                        </div>
                        <div>
                          <label className="text-sm opacity-60 mb-2 block">Visual Theme</label>
                          <div className="grid grid-cols-4 gap-2">
                            {(['purple', 'cyan', 'green', 'red'] as VisualTheme[]).map((theme) => (
                              <button
                                key={theme}
                                onClick={() => setVisualTheme(theme)}
                                className="h-12 rounded border-2 transition-all"
                                style={{
                                  background: themeColors[theme].primary,
                                  borderColor: visualTheme === theme ? 'white' : themeColors[theme].secondary,
                                  boxShadow: visualTheme === theme ? `0 0 20px ${themeColors[theme].glow}` : 'none'
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </Card>

            {sessionLogs.length > 0 && (
              <Card className="bg-black/60 border-2 p-6 backdrop-blur-sm" style={{ borderColor: currentTheme.primary }}>
                <h3 className="text-xl font-bold mb-4" style={{ color: currentTheme.primary }}>
                  SESSION LOGS ({sessionLogs.length})
                </h3>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {sessionLogs.map((log) => (
                    <div 
                      key={log.id} 
                      className="bg-black/60 p-3 rounded border"
                      style={{ borderColor: currentTheme.secondary }}
                    >
                      <div className="flex justify-between text-xs opacity-60 mb-1">
                        <span>{formatTime(log.timestamp)}</span>
                        <span>{formatFrequency(log.frequency)} | EMF: {log.emfLevel.toFixed(1)}</span>
                      </div>
                      <div className="text-sm" style={{ color: currentTheme.primary }}>{log.note}</div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-6">
            <Card className="bg-black/60 border-2 p-6 backdrop-blur-sm" style={{ borderColor: currentTheme.primary }}>
              <div className="flex items-center gap-2 mb-4">
                <Activity className="w-5 h-5" style={{ color: currentTheme.primary }} />
                <h3 className="text-xl font-bold" style={{ color: currentTheme.primary }}>EMF DETECTOR</h3>
              </div>
              
              <motion.div
                animate={{
                  boxShadow: emfLevel > 70 
                    ? `0 0 30px ${getEMFColor()}` 
                    : emfLevel > 30 
                    ? `0 0 15px ${getEMFColor()}` 
                    : 'none'
                }}
                className="bg-black/80 rounded-lg p-6 border-2 mb-4"
                style={{ borderColor: getEMFColor() }}
              >
                <div className="text-5xl font-mono font-bold text-center mb-2" style={{ color: getEMFColor() }}>
                  {emfLevel.toFixed(1)}
                </div>
                <div className="text-center text-sm font-bold" style={{ color: getEMFColor() }}>
                  {getEMFLabel()}
                </div>
              </motion.div>

              <div className="space-y-2">
                {[...Array(10)].map((_, i) => (
                  <div key={i} className="flex gap-1">
                    {[...Array(10)].map((_, j) => {
                      const level = (9 - i) * 10 + j;
                      return (
                        <motion.div
                          key={j}
                          className="h-3 flex-1 rounded-sm"
                          animate={{
                            background: emfLevel >= level 
                              ? level < 30 
                                ? 'rgb(34, 197, 94)' 
                                : level < 70 
                                ? 'rgb(234, 179, 8)' 
                                : 'rgb(239, 68, 68)'
                              : 'rgba(255,255,255,0.1)',
                            boxShadow: emfLevel >= level && emfLevel > 70 ? '0 0 10px rgba(239, 68, 68, 0.8)' : 'none'
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </Card>

            <Card className="bg-black/60 border-2 p-6 backdrop-blur-sm" style={{ borderColor: currentTheme.primary }}>
              <h3 className="text-xl font-bold mb-4" style={{ color: currentTheme.primary }}>SESSION STATS</h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="opacity-60">Duration:</span>
                  <span className="text-2xl font-mono font-bold" style={{ color: currentTheme.primary }}>
                    {formatTime(sessionTime)}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="opacity-60">Anomalies:</span>
                  <span className="text-xl font-bold" style={{ color: currentTheme.primary }}>
                    {sessionStats.anomalies}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="opacity-60">EMF Spikes:</span>
                  <span className="text-xl font-bold" style={{ color: 'rgb(239, 68, 68)' }}>
                    {sessionStats.emfSpikes}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="opacity-60">Word Triggers:</span>
                  <span className="text-xl font-bold" style={{ color: 'rgb(34, 211, 238)' }}>
                    {sessionStats.wordTriggers}
                  </span>
                </div>
              </div>
            </Card>

            <Dialog open={showHistory} onOpenChange={setShowHistory}>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full"
                  style={{ borderColor: currentTheme.primary, color: currentTheme.primary }}
                >
                  <Save className="mr-2" />
                  SESSION HISTORY ({sessionHistory.length})
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-black/95 border-2 max-w-2xl max-h-[80vh] overflow-y-auto" style={{ borderColor: currentTheme.primary }}>
                <DialogHeader>
                  <DialogTitle style={{ color: currentTheme.primary }}>Session History</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  {sessionHistory.length === 0 ? (
                    <div className="text-center opacity-60 py-8">No sessions recorded yet</div>
                  ) : (
                    sessionHistory.map((session) => (
                      <div 
                        key={session.id}
                        className="bg-black/60 p-4 rounded border"
                        style={{ borderColor: currentTheme.secondary }}
                      >
                        <div className="flex justify-between mb-2">
                          <span className="font-bold" style={{ color: currentTheme.primary }}>
                            {new Date(session.startTime).toLocaleString()}
                          </span>
                          <span className="opacity-60">{formatTime(session.duration)}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-sm">
                          <div>
                            <div className="opacity-60 text-xs">Anomalies</div>
                            <div style={{ color: currentTheme.primary }}>{session.anomalies}</div>
                          </div>
                          <div>
                            <div className="opacity-60 text-xs">EMF Spikes</div>
                            <div style={{ color: 'rgb(239, 68, 68)' }}>{session.emfSpikes}</div>
                          </div>
                          <div>
                            <div className="opacity-60 text-xs">Words</div>
                            <div style={{ color: 'rgb(34, 211, 238)' }}>{session.wordTriggers}</div>
                          </div>
                        </div>
                        {session.logs.length > 0 && (
                          <div className="mt-3 pt-3 border-t" style={{ borderColor: currentTheme.secondary }}>
                            <div className="text-xs opacity-60 mb-2">{session.logs.length} logged events</div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

      <div className="fixed bottom-4 right-4 flex flex-col gap-2">
        <motion.div
          animate={{
            opacity: isScanning ? 1 : 0.3,
            scale: isScanning ? [1, 1.1, 1] : 1
          }}
          transition={{ repeat: isScanning ? Infinity : 0, duration: 2 }}
          className="w-4 h-4 rounded-full"
          style={{ background: 'rgb(239, 68, 68)', boxShadow: isScanning ? '0 0 20px rgba(239, 68, 68, 0.8)' : 'none' }}
        />
      </div>
    </div>
  );
}
