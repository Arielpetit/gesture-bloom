import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, Hand, Loader2, Maximize2, Minimize2, Palette, Pause, Play, RotateCcw, Sparkles, ThumbsUp, Video, Volume2 } from 'lucide-react';
import { PatternType, GestureType, ParticleColor } from '@/types/particle';
import { PARTICLE_COLORS } from '@/constants/patterns';
import { useHandTracking, type TrackingMode } from '@/hooks/useHandTracking';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { ParticleScene, type SceneHandle } from '@/components/ParticleScene';
import { Landing } from '@/components/Landing';
import { GestureFeedback } from '@/components/GestureFeedback';
import { RecordControls } from '@/components/RecordControls';
import { CreatePanel } from '@/components/CreatePanel';
import { MusicPicker } from '@/components/MusicPicker';
import { getSongUrl, peekSongUrl, preloadSongs } from '@/lib/songCache';
import { BUILT_IN_TRACKS, type Track } from '@/constants/tracks';
import { shapeFromImage, type ParticleShape } from '@/utils/shapeSampling';
import { CameraPreview } from '@/components/CameraPreview';
import { cn } from '@/lib/utils';
import { useLang, type L, type Lang } from '@/lib/i18n';

type SequenceItem = {
  text: string;
  delay?: number; // duration to show this text in ms
};

type StoryStep = {
  id: string;
  pattern: PatternType;
  mode: 'gesture' | 'final';
  trigger?: GestureType;
  signName?: string;
  signIcon?: string;
  label: string;
  particleText: string | SequenceItem[];
  guide: string;
  prompt?: string;
  image?: boolean;
  delay?: number;
  autoNext?: boolean;
};

/** Same as StoryStep, with every visible text in English and French. */
type RawStep = Omit<StoryStep, 'signName' | 'particleText' | 'guide' | 'prompt'> & {
  signName?: L;
  particleText: L | { text: L; delay?: number }[];
  guide: L;
  prompt?: L;
};

const getColor = (id: string) => PARTICLE_COLORS.find(color => color.id === id) ?? PARTICLE_COLORS[0];

const STORY: RawStep[] = [
  {
    id: 'intro',
    mode: 'gesture',
    trigger: 'okSign',
    signName: { en: 'OK sign', fr: 'signe OK' },
    signIcon: '👌',
    pattern: 'heart',
    label: 'Start',
    particleText: { en: 'Free particles', fr: 'Particules libres' },
    guide: {
      en: 'Put your hand in front of the camera, then make an OK sign.',
      fr: 'Place ta main devant la caméra, puis fais le signe OK.',
    },
    prompt: { en: 'Start', fr: 'Commencer' },
  },
  {
    id: 'arrival',
    mode: 'gesture',
    trigger: 'peace',
    signName: { en: 'peace sign', fr: 'signe de paix' },
    signIcon: '✌️',
    pattern: 'wordArrival',
    label: '1',
    particleText: [
      {
        text: {
          en: 'Sometimes… some people come into our lives without warning.',
          fr: 'Parfois… certaines personnes arrivent dans nos vies sans prévenir.',
        },
        delay: 9000,
      },
      {
        text: {
          en: 'And before we even notice… they start to take an important place',
          fr: 'Et sans qu’on s’en rende compte… elles commencent à prendre une place importante',
        },
      },
    ],
    guide: { en: 'Make a peace sign to reveal the story.', fr: 'Fais le signe de paix pour découvrir l’histoire.' },
    prompt: { en: 'Next', fr: 'Suivant' },
  },
  {
    id: 'made-better',
    mode: 'gesture',
    trigger: 'callMe',
    signName: { en: 'call me sign', fr: 'signe « appelle-moi »' },
    signIcon: '🤙',
    pattern: 'wordMoments',
    label: '2',
    particleText: {
      en: 'You made so many moments more beautiful without even knowing it',
      fr: 'Tu as rendu beaucoup de moments plus beaux sans même le savoir',
    },
    guide: { en: 'Make the call me sign.', fr: 'Fais le signe « appelle-moi ».' },
    prompt: { en: 'Next', fr: 'Suivant' },
  },
  {
    id: 'moments',
    mode: 'gesture',
    trigger: 'rock',
    signName: { en: 'rock sign', fr: 'signe rock' },
    signIcon: '🤘',
    pattern: 'wordSimple',
    label: '3',
    particleText: [
      { text: { en: 'I really like the moments with you.', fr: 'J’aime assez bien les moments avec toi.' }, delay: 9000 },
      { text: { en: 'I love your energy.', fr: 'J’aime ton énergie.' }, delay: 9000 },
      { text: { en: 'And above all… I love the person you are', fr: 'Et surtout… j’aime la personne que tu es' } },
    ],
    guide: { en: 'Make the rock sign.', fr: 'Fais le signe rock.' },
    prompt: { en: 'Next', fr: 'Suivant' },
  },
  {
    id: 'simple',
    mode: 'gesture',
    trigger: 'pointing',
    signName: { en: 'pointing finger', fr: 'doigt pointé' },
    signIcon: '☝️',
    pattern: 'wordEnergy',
    label: '4',
    particleText: [
      {
        text: {
          en: 'I could have given you something fairly classic to mark the moment…',
          fr: 'Je pouvais t’offrir quelque chose d’assez classique pour symboliser le moment…',
        },
        delay: 9000,
      },
      {
        text: {
          en: 'but above all I wanted to create something that comes from me',
          fr: 'mais je voulais surtout créer quelque chose qui vienne de moi',
        },
        delay: 9000,
      },
      { text: { en: 'I don’t want to make this too long…', fr: 'Je ne veux pas être assez long…' } },
    ],
    guide: { en: 'Point one finger up.', fr: 'Pointe un doigt vers le haut.' },
    prompt: { en: 'Continue', fr: 'Suite' },
  },
  {
    id: 'final-narrative',
    mode: 'gesture',
    trigger: 'middleFinger',
    signName: { en: 'middle finger', fr: 'doigt d’honneur' },
    signIcon: '🖕',
    pattern: 'wordFromMe',
    label: '5',
    particleText: [
      { text: { en: 'So, Joys ❤️', fr: 'Alors Joys ❤️' }, delay: 9000 },
      { text: { en: 'Will you be my girlfriend?', fr: 'Veux-tu être ma petite amie ?' } },
    ],
    guide: {
      en: 'Show the middle finger to start the final message.',
      fr: 'Fais le doigt d’honneur pour commencer le message final.',
    },
    prompt: { en: 'Final question', fr: 'Question finale' },
    image: true,
  },
  {
    id: 'victory',
    mode: 'gesture',
    trigger: 'thumbUp',
    signName: { en: 'thumbs up', fr: 'pouce levé' },
    signIcon: '👍',
    pattern: 'victoryHeart',
    label: '❤️',
    particleText: { en: 'I LOVE YOU! ❤️', fr: 'JE T’AIME ! ❤️' },
    guide: { en: 'Give a thumbs up to say YES! ✨', fr: 'Fais un pouce en l’air pour dire OUI ! ✨' },
    image: false,
    prompt: { en: 'YES!', fr: 'OUI !' },
  },
];

/** The story in one language, in the shape the rest of the page uses. */
const localizeStory = (lang: Lang): StoryStep[] =>
  STORY.map(step => ({
    ...step,
    signName: step.signName?.[lang],
    guide: step.guide[lang],
    prompt: step.prompt?.[lang],
    particleText: Array.isArray(step.particleText)
      ? step.particleText.map(part => ({ text: part.text[lang], delay: part.delay }))
      : step.particleText[lang],
  }));

const STORY_LENGTH = STORY.length;

const haptic = (ms = 18) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
};

const DEMO_STEP_MS = 7000;
// After the big question: how long to wait before reassuring her, how long each line stays,
// and how many times it may happen (so it never nags).
const PAUSE_FIRST_MS = 8000;
const PAUSE_AGAIN_MS = 15000;
const PAUSE_LINE_MS = 4500;
const PAUSE_MAX = 2;
const TRACK_KEY = 'gesture-bloom:track';
const MUSIC_VOLUME = 0.48;
/** 0.05 s of silence, used to unlock audio before the song has been saved. */
const SILENT_WAV =
  'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';

const savedTrackId = () => {
  try {
    return localStorage.getItem(TRACK_KEY);
  } catch {
    return null;
  }
};



const colorChoices = [
  getColor('white'),
  getColor('cyan'),
  getColor('coral'),
  getColor('gold'),
  getColor('emerald'),
  getColor('magenta'),
  getColor('violet'),
];

const Index = () => {
  const { lang, setLang, t } = useLang();
  const storySteps = useMemo(() => localizeStory(lang), [lang]);
  const [stepIndex, setStepIndex] = useState(0);
  const [sequenceIndex, setSequenceIndex] = useState(0);
  const [hasCompletedAll, setHasCompletedAll] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [particleCount, setParticleCount] = useState(4200);
  const [selectedColor, setSelectedColor] = useState<ParticleColor>(getColor('coral'));
  const [customColor, setCustomColor] = useState(getColor('white').color);
  const [stage, setStage] = useState<'landing' | 'story'>('landing');
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('off');
  const [customShape, setCustomShape] = useState<ParticleShape | null>(null);
  const [scene, setScene] = useState<SceneHandle | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const reducedMotion = useReducedMotion();
  const { gestureState, handRef, videoRef, isLoading, error, restart } = useHandTracking(trackingMode);
  const isDemo = trackingMode === 'demo';
  const gestureBufferRef = useRef<GestureType[]>([]);
  const lastAdvanceRef = useRef(0);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const fadeIdRef = useRef(0);
  const switchIdRef = useRef(0);
  /** True while the music should be playing (started and not stopped by the user). */
  const wantMusicRef = useRef(false);
  const startingRef = useRef(false);
  const [musicLoading, setMusicLoading] = useState(false);
  const [customTrack, setCustomTrack] = useState<Track | null>(null);
  const tracks = useMemo(() => (customTrack ? [...BUILT_IN_TRACKS, customTrack] : BUILT_IN_TRACKS), [customTrack]);
  const [trackId, setTrackId] = useState(
    () => BUILT_IN_TRACKS.find(t => t.id === savedTrackId())?.id ?? BUILT_IN_TRACKS[0].id
  );
  // Read inside startSound, which effects capture once: a ref always has the latest pick.
  const trackSrcRef = useRef(BUILT_IN_TRACKS.find(t => t.id === trackId)?.src ?? BUILT_IN_TRACKS[0].src);

  const activeStep = storySteps[stepIndex];
  const canAdvance = activeStep.mode === 'gesture' && stepIndex < storySteps.length - 1;
  const isWaiting = stepIndex === 0;

  useEffect(() => {
    const isSmallScreen = window.matchMedia('(max-width: 760px)').matches;
    const lowEnd = (navigator.hardwareConcurrency || 4) <= 4;
    setParticleCount(isSmallScreen ? (lowEnd ? 5000 : 7000) : 18000);
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    setSequenceIndex(0);
  }, [stepIndex]);

  useEffect(() => {
    const activeStep = storySteps[stepIndex];
    let timer: number | undefined;
    
    if (Array.isArray(activeStep.particleText)) {
      const currentPart = activeStep.particleText[sequenceIndex];
      if (currentPart?.delay) {
        if (sequenceIndex < activeStep.particleText.length - 1) {
          timer = window.setTimeout(() => {
            setSequenceIndex(idx => idx + 1);
          }, currentPart.delay);
        } else if (activeStep.autoNext) {
          timer = window.setTimeout(() => {
            setStepIndex(prev => Math.min(storySteps.length - 1, prev + 1));
          }, currentPart.delay);
        }
      }
    } else if (activeStep.autoNext && activeStep.delay) {
      timer = window.setTimeout(() => {
        setStepIndex(prev => Math.min(storySteps.length - 1, prev + 1));
      }, activeStep.delay);
    }

    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [stepIndex, sequenceIndex]);

  useEffect(() => {
    const currentGesture = gestureState.gesture;
    if (currentGesture === 'none') return;

    gestureBufferRef.current.push(currentGesture);
    if (gestureBufferRef.current.length > 15) {
      gestureBufferRef.current.shift();
    }

    const counts: Record<string, number> = {};
    gestureBufferRef.current.forEach(g => counts[g] = (counts[g] || 0) + 1);
    const mostFrequent = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];

    // Chronological restriction: only check the NEXT step, unless completed all
    const nextStepIdx = stepIndex + 1;
    if (nextStepIdx < storySteps.length && storySteps[nextStepIdx].trigger === mostFrequent) {
      const now = Date.now();
      if (now - lastAdvanceRef.current > 1500) {

        
        const isAtEndOfSequence = !Array.isArray(activeStep.particleText) || 
                                 sequenceIndex === activeStep.particleText.length - 1;

        if (isAtEndOfSequence) {
          lastAdvanceRef.current = now;
          setSequenceIndex(0);
          gestureBufferRef.current = [];
          setStepIndex(nextStepIdx);
          haptic(30);
          if (nextStepIdx === storySteps.length - 1) setHasCompletedAll(true);
          if (!soundOn) void startSound();
        }
      }
    }
    
    // If completed all, allow jumping to any step
    if (hasCompletedAll) {
      for (let i = 0; i < storySteps.length; i++) {
        if (i !== stepIndex && storySteps[i].trigger === mostFrequent) {
          setStepIndex(i);
          setSequenceIndex(0);
          gestureBufferRef.current = [];
          break;
        }
      }
    }
  }, [gestureState, stepIndex, soundOn, hasCompletedAll, sequenceIndex]);

  // "Take your time": if she has not answered the question after a while,
  // the question softly turns into reassurance, then comes back.
  const [pausePhase, setPausePhase] = useState<0 | 1 | 2>(0);
  const onQuestion =
    stage === 'story' && !customShape && activeStep.id === 'final-narrative' && sequenceIndex === 1;
  useEffect(() => {
    setPausePhase(0);
    if (!onQuestion) return;
    const timers: number[] = [];
    let shown = 0;
    const cycle = (wait: number) => {
      timers.push(
        window.setTimeout(() => {
          setPausePhase(1);
          timers.push(
            window.setTimeout(() => {
              setPausePhase(2);
              timers.push(
                window.setTimeout(() => {
                  setPausePhase(0);
                  shown++;
                  if (shown < PAUSE_MAX) cycle(PAUSE_AGAIN_MS);
                }, PAUSE_LINE_MS)
              );
            }, PAUSE_LINE_MS)
          );
        }, wait)
      );
    };
    cycle(PAUSE_FIRST_MS);
    return () => timers.forEach(id => window.clearTimeout(id));
  }, [onQuestion]);

  // Demo mode walks through the story by itself.
  useEffect(() => {
    if (!isDemo || stage !== 'story' || customShape) return;
    const step = storySteps[stepIndex];
    const atEnd = !Array.isArray(step.particleText) || sequenceIndex === step.particleText.length - 1;
    if (!atEnd || stepIndex >= storySteps.length - 1) return;
    const t = window.setTimeout(() => {
      setStepIndex(i => Math.min(i + 1, storySteps.length - 1));
    }, DEMO_STEP_MS);
    return () => window.clearTimeout(t);
  }, [isDemo, stage, stepIndex, sequenceIndex, customShape]);

  // Drop an image anywhere to turn it into particles.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDropActive(true);
    };
    const onLeave = (e: DragEvent) => {
      if (e.relatedTarget === null) setDropActive(false);
    };
    const onDrop = async (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDropActive(false);
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      try {
        setCustomShape(await shapeFromImage(file));
        setStage('story');
      } catch {
        /* not an image: ignore */
      }
    };
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (stage !== 'story') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Escape' && customShape) {
        setCustomShape(null);
        return;
      }
      if (e.code === 'Space' || e.code === 'ArrowRight' || e.code === 'PageDown') {
        e.preventDefault();
        navRef.current.next();
      } else if (e.code === 'ArrowLeft' || e.code === 'PageUp') {
        e.preventDefault();
        navRef.current.prev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stage, customShape]);

  // ONE audio element for the whole app: two songs can never play at once.
  const getPlayer = () => {
    if (!playerRef.current) {
      const p = new Audio();
      p.loop = true;
      p.preload = 'auto';
      p.addEventListener('playing', () => {
        if (wantMusicRef.current) {
          setSoundOn(true);
          if (p.volume < MUSIC_VOLUME) void fadeTo(MUSIC_VOLUME, 600);
        }
      });
      playerRef.current = p;
      musicRef.current = p;
    }
    return playerRef.current;
  };

  /** Fade the player's volume. A newer fade cancels an older one. */
  const fadeTo = (to: number, ms: number) =>
    new Promise<void>(resolve => {
      const p = getPlayer();
      const id = ++fadeIdRef.current;
      const from = p.volume;
      const start = performance.now();
      const step = (now: number) => {
        if (fadeIdRef.current !== id) return resolve();
        const k = Math.min(1, (now - start) / ms);
        p.volume = Math.min(1, Math.max(0, from + (to - from) * k));
        if (k < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });

  /** Point the player at the song's local copy (downloaded once, then kept on the device). */
  const loadTrack = async (p: HTMLAudioElement, src: string) => {
    const url = await getSongUrl(src);
    if (p.dataset.src !== src || p.error) {
      p.src = url;
      p.dataset.src = src;
    }
  };

  useEffect(() => {
    // Save the chosen song first, then the others, so the story works offline afterwards.
    const first = trackSrcRef.current;
    void preloadSongs([first, ...BUILT_IN_TRACKS.map(t => t.src).filter(src => src !== first)]);
    return () => {
      playerRef.current?.pause();
    };
  }, []);

  const stopSound = () => {
    const p = playerRef.current;
    wantMusicRef.current = false;
    ++fadeIdRef.current;
    ++switchIdRef.current;
    p?.pause();
    setSoundOn(false);
  };

  const startSound = async () => {
    const p = getPlayer();
    // `paused` turns false the moment play() is called, so repeat calls
    // (gesture effect, buttons, keys) while it is starting are ignored.
    if (!p.paused || startingRef.current) return;
    startingRef.current = true;
    wantMusicRef.current = true;
    try {
      // Only the very first time on a device can this wait for a download.
      if (!peekSongUrl(trackSrcRef.current)) setMusicLoading(true);
      let src = trackSrcRef.current;
      await loadTrack(p, src);
      while (src !== trackSrcRef.current) {
        // Another song was picked while this one was loading.
        src = trackSrcRef.current;
        await loadTrack(p, src);
      }
      if (!wantMusicRef.current) return; // stopped while loading
      p.volume = 0;
      await p.play();
      setSoundOn(true);
      void fadeTo(MUSIC_VOLUME, 600);
    } catch {
      // Autoplay blocked or download failed: stay silent, the Play button retries.
      wantMusicRef.current = false;
      setSoundOn(false);
    } finally {
      startingRef.current = false;
      setMusicLoading(false);
    }
  };

  const selectTrack = async (track: Track) => {
    setTrackId(track.id);
    trackSrcRef.current = track.src;
    if (!track.src.startsWith('blob:')) {
      try {
        localStorage.setItem(TRACK_KEY, track.id);
      } catch {
        /* storage blocked: choice lasts for this visit only */
      }
    }

    const p = playerRef.current;
    const loading = getSongUrl(track.src); // start saving it right away
    loading.catch(() => {
      /* reported when it is played */
    });
    if (!p || p.paused) return; // not playing: the new song starts with Play
    // Crossfade on the same element: fade out, swap source, fade in.
    const id = ++switchIdRef.current;
    await fadeTo(0, 350);
    if (switchIdRef.current !== id) return;
    try {
      await loadTrack(p, track.src);
      if (switchIdRef.current !== id) return;
      await p.play();
      if (switchIdRef.current === id) void fadeTo(MUSIC_VOLUME, 600);
    } catch {
      setSoundOn(false);
    }
  };

  const chooseOwnSong = (file: File) => {
    if (customTrack) URL.revokeObjectURL(customTrack.src);
    const track: Track = {
      id: 'custom',
      name: file.name.replace(/\.[^.]+$/, ''),
      artist: t('yourDevice'),
      src: URL.createObjectURL(file),
    };
    setCustomTrack(track);
    trackSrcRef.current = track.src;
    setTrackId(track.id);
    const p = playerRef.current;
    if (p && !p.paused) void selectTrack(track);
    else void startSound();
  };

  const toggleSound = () => {
    if (soundOn) {
      stopSound();
      return;
    }

    void startSound();
  };

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }

    await document.documentElement.requestFullscreen();
  };

  /**
   * Browsers (Safari/iOS above all) only let audio start inside a tap or click.
   * The song normally starts later, from a hand gesture, which is not one, so
   * "unlock" the player now, silently, while we are still inside the click.
   */
  const unlockAudio = () => {
    const p = getPlayer();
    if (!p.paused) return;
    const local = peekSongUrl(trackSrcRef.current);
    if (local && p.dataset.src !== trackSrcRef.current) {
      p.src = local;
      p.dataset.src = trackSrcRef.current;
    } else if (!local && !p.src) {
      p.src = SILENT_WAV; // the real song is set once it is saved on the device
    }
    p.muted = true;
    p.play().catch(() => {
      /* interrupted by the pause below: expected */
    });
    p.pause();
    p.muted = false;
  };

  const begin = (mode: TrackingMode) => {
    haptic();
    unlockAudio();
    setTrackingMode(mode);
    setStage('story');
  };

  const handleScene = useCallback((handle: SceneHandle | null) => setScene(handle), []);

  const lastStep = storySteps.length - 1;
  const partCount = Array.isArray(activeStep.particleText) ? activeStep.particleText.length : 1;
  const canGoNext = sequenceIndex < partCount - 1 || stepIndex < lastStep;
  const canGoPrev = sequenceIndex > 0 || stepIndex > 0;

  /** Next text part of this screen, else the next screen. */
  const goNext = () => {
    if (!canGoNext) return;
    haptic(20);
    setCustomShape(null);
    lastAdvanceRef.current = Date.now();
    gestureBufferRef.current = [];
    if (sequenceIndex < partCount - 1) {
      setSequenceIndex(i => i + 1);
      return;
    }
    const nextIdx = stepIndex + 1;
    setStepIndex(nextIdx);
    setSequenceIndex(0);
    if (nextIdx === lastStep) setHasCompletedAll(true);
    if (!soundOn) void startSound();
  };

  /** Previous text part of this screen, else the previous screen. */
  const goPrev = () => {
    if (!canGoPrev) return;
    haptic(20);
    setCustomShape(null);
    lastAdvanceRef.current = Date.now();
    gestureBufferRef.current = [];
    if (sequenceIndex > 0) {
      setSequenceIndex(i => i - 1);
      return;
    }
    setStepIndex(i => i - 1);
    setSequenceIndex(0);
  };

  // Keyboard handler is registered once; this keeps it calling the latest functions.
  const navRef = useRef({ next: goNext, prev: goPrev });
  navRef.current = { next: goNext, prev: goPrev };

  const advanceManually = goNext;

  const progress = ((stepIndex + 1) / STORY_LENGTH) * 100;

  const handleCustomColorChange = (color: string) => {
    setCustomColor(color);
    setSelectedColor({
      id: 'custom',
      name: 'Custom',
      color,
      hsl: [0, 0, 100],
    });
  };

  const isAtEndOfSequence = useMemo(() => {
    if (Array.isArray(activeStep.particleText)) {
      return sequenceIndex === activeStep.particleText.length - 1;
    }
    return true;
  }, [activeStep.particleText, sequenceIndex]);

  // The portrait only appears with the last sentence of its screen ("Will you be my girlfriend?").
  // Until then the text stays centred instead of making room for it.
  const portraitShown =
    stage === 'story' &&
    !customShape &&
    !!activeStep.image &&
    (activeStep.id !== 'final-narrative' || sequenceIndex === 1);

  const nextStep = stepIndex < storySteps.length - 1 ? storySteps[stepIndex + 1] : null;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#030508] text-white">
      <ParticleScene
        pattern={stage === 'landing' ? 'wordSimple' : activeStep.pattern}
        color={selectedColor}
        gestureState={gestureState}
        handRef={handRef}
        particleCount={particleCount}
        isImageVisible={portraitShown}
        customText={stage === 'landing'
          ? (window.innerWidth < window.innerHeight ? 'Gesture\nBloom' : 'Gesture Bloom')
          : pausePhase === 1
            ? t('takeTime')
            : pausePhase === 2
              ? t('noRush')
              : typeof activeStep.particleText === 'string'
                ? activeStep.particleText
                : (activeStep.particleText[sequenceIndex]?.text || '')}
        customShape={stage === 'story' ? customShape : null}
        reducedMotion={reducedMotion}
        onReady={handleScene}
      />

      {trackingMode === 'camera' && <CameraPreview videoRef={videoRef} handRef={handRef} />}

      <GestureFeedback
        gesture={gestureState.gesture}
        isDetected={gestureState.isDetected}
        watching={stage === 'story' && trackingMode === 'camera' && !isLoading && !error}
      />

      {dropActive && (
        <div className="pointer-events-none fixed inset-4 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-white/40 bg-black/40 text-sm font-semibold text-white backdrop-blur-sm">
          {t('dropImage')}
        </div>
      )}

      {stage === 'landing' && (
        <Landing onStartCamera={() => begin('camera')} onStartDemo={() => begin('demo')} />
      )}

      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_55%_50%,transparent_0%,rgba(3,5,8,0.08)_38%,rgba(3,5,8,0.62)_82%)]" />
      <div className="pointer-events-none absolute inset-0 z-10 proposal-grain opacity-[0.18]" />

      {stage === 'story' && (
      <main className="relative z-20 flex min-h-screen flex-col px-4 py-4 md:px-6 md:py-6">
        <header className={cn(
          "flex items-center justify-between gap-4 transition-all duration-500",
          sidebarOpen ? "md:ml-[21.5rem]" : "md:ml-0"
        )}>
          <div>
            <div className="hidden whitespace-nowrap text-[10px] sm:block font-semibold uppercase tracking-[0.32em] text-white/45">Gesture Bloom</div>
            <div className="mt-1 h-1 w-16 overflow-hidden sm:w-36 rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-white transition-all duration-700"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                aria-label={t('openSettings')}
                className="pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 sm:px-4 text-sm font-medium text-white/70 backdrop-blur-md transition hover:border-white/35 hover:text-white"
              >
                <Palette className="h-4 w-4" />
                <span className="hidden sm:inline">{t('settings')}</span>
              </button>
            )}

            <div
              role="group"
              aria-label={t('language')}
              className="pointer-events-auto inline-flex h-11 items-center rounded-full border border-white/15 bg-white/[0.06] p-1 backdrop-blur-md"
            >
              {(['en', 'fr'] as const).map(code => (
                <button
                  key={code}
                  onClick={() => setLang(code)}
                  aria-pressed={lang === code}
                  className={cn(
                    'h-9 rounded-full px-2.5 text-xs font-bold uppercase tracking-wider transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white',
                    lang === code ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                  )}
                >
                  {code}
                </button>
              ))}
            </div>

            <RecordControls scene={scene} audio={musicRef.current} />

            <button
              onClick={toggleFullscreen}
              className="pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border border-rose-400/40 bg-rose-500/10 px-3.5 sm:px-4 text-sm font-bold text-rose-100 backdrop-blur-md transition hover:border-rose-400/60 hover:bg-rose-500/20 shadow-[0_0_20px_rgba(244,63,94,0.15)]"
              aria-label={isFullscreen ? t('exitFullscreen') : t('goFullscreen')}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden whitespace-nowrap lg:inline">{isFullscreen ? t('exitFullscreen') : t('goFullscreen')}</span>
            </button>

            <button
              onClick={toggleSound}
              className={cn(
                'pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 sm:px-4 text-sm font-medium text-white/70 backdrop-blur-md transition hover:border-white/35 hover:text-white',
                soundOn && 'border-rose-300/60 text-rose-100 shadow-[0_0_24px_rgba(251,113,133,0.28)]'
              )}
              aria-label={soundOn ? t('stopMusic') : t('playMusic')}
            >
              <Volume2 className="h-4 w-4" />
              {musicLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : soundOn ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">{soundOn ? t('stop') : t('play')}</span>
            </button>
          </div>
        </header>

        {portraitShown && (
          <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center p-6 pb-48 text-center sm:pb-64">
            {/* No frame: soft radial fade + screen blend so the dark image background melts into the page */}
            <img
              src="/portrait.webp"
              alt={t('portraitAlt')}
              className="mb-6 w-72 animate-in fade-in zoom-in-95 duration-1000 mix-blend-screen sm:w-96 md:w-[28rem]"
              style={{
                WebkitMaskImage: 'radial-gradient(ellipse 58% 56% at 50% 44%, #000 38%, rgba(0,0,0,0.6) 62%, transparent 100%)',
                maskImage: 'radial-gradient(ellipse 58% 56% at 50% 44%, #000 38%, rgba(0,0,0,0.6) 62%, transparent 100%)',
              }}
            />
            {/* Removed overlay text as requested - now only particles will show the text */}
          </div>
        )}

        {/* Floating Next Gesture Hint - only show if sequence done AND no sign detected yet */}
        {isAtEndOfSequence && nextStep && !customShape && (!gestureState.isDetected || gestureState.gesture === 'none') && (
          <div className={cn(
            "pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 animate-in fade-in slide-in-from-bottom-8 duration-1000",
            sidebarOpen && "max-md:hidden"
          )}>
            <div className="flex flex-col items-center gap-4">
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-white/20 bg-white/[0.08] text-4xl shadow-[0_0_40px_rgba(255,255,255,0.15)] backdrop-blur-xl">
                {nextStep.signIcon}
              </div>
              <div className="rounded-full border border-white/15 bg-black/60 px-6 py-2 backdrop-blur-md">
                <p className="text-xs font-bold uppercase tracking-[0.3em] text-white/90">
                  {(() => {
                    const [before, after] = t('showToContinue', '\u0000').split('\u0000');
                    return (
                      <>
                        {before}
                        <span className="text-rose-300">{nextStep.signName}</span>
                        {after}
                      </>
                    );
                  })()}
                </p>
              </div>
            </div>
          </div>
        )}

        <nav
          aria-label={t('storyNav')}
          className={cn(
            "fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-black/55 p-1 backdrop-blur-md",
            sidebarOpen && "max-md:hidden md:left-[calc(50%+10.75rem)]"
          )}
        >
          <button
            onClick={goPrev}
            disabled={!canGoPrev}
            aria-label={t('previous')}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <span className="min-w-[4.5rem] text-center text-xs font-semibold tabular-nums text-white/70" aria-live="polite">
            {stepIndex + 1} / {STORY_LENGTH}
            {partCount > 1 && <span className="text-white/40"> · {sequenceIndex + 1}/{partCount}</span>}
          </span>
          <button
            onClick={goNext}
            disabled={!canGoNext}
            aria-label={t('next')}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-black transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-30 disabled:hover:scale-100"
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </nav>

        <aside className={cn(
          "fixed bottom-4 left-4 right-4 z-30 max-h-[72vh] overflow-y-auto overscroll-contain rounded-2xl border border-white/12 bg-black/55 p-4 text-left shadow-[0_28px_90px_rgba(0,0,0,0.55)] backdrop-blur-xl transition-all duration-500 ease-in-out md:bottom-6 md:left-6 md:top-6 md:w-80 md:overflow-y-auto",
          !sidebarOpen && "pointer-events-none -translate-x-[120%] opacity-0 md:right-auto"
        )}>
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-white/45">{t('guide')}</p>
              <h1 className="mt-1 text-xl font-semibold tracking-normal text-white">{t('proposalFlow')}</h1>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/60 transition hover:border-white/30 hover:text-white"
              aria-label={t('closeSidebar')}
            >
              <Minimize2 className="h-4 w-4 rotate-45" />
            </button>
          </div>

          <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
              <Hand className={cn('h-4 w-4', gestureState.isDetected ? 'text-emerald-200' : 'text-white/45')} />
              {t('signNow')}
            </div>
            <p className="text-sm leading-relaxed text-white/68">
              <span className="mr-2 text-base">{activeStep.signIcon ?? '✨'}</span>
              {activeStep.signName ?? t('finalMoment')}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-white/45">{activeStep.guide}</p>
          </div>

          <div className="mb-4 space-y-2">
            {storySteps.map((step, index) => (
              <div
                key={step.id}
                className={cn(
                  'rounded-xl border px-3 py-2 transition',
                  stepIndex === index
                    ? 'border-white/35 bg-white/[0.10] text-white'
                    : 'border-white/10 bg-white/[0.03] text-white/45'
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[10px] font-bold uppercase tracking-[0.22em]">
                    {step.signIcon ? `${step.signIcon} ${step.signName}` : step.label}
                  </span>
                  <span className="text-[10px] uppercase tracking-[0.18em]">
                    {stepIndex === index ? t('now') : t('next')}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-snug">
                  {typeof step.particleText === 'string' 
                    ? step.particleText 
                    : step.particleText[0].text}
                </p>
              </div>
            ))}
          </div>

          <MusicPicker
            tracks={tracks}
            selectedId={trackId}
            playing={soundOn}
            onSelect={track => void selectTrack(track)}
            onFile={chooseOwnSong}
          />

          <CreatePanel shape={customShape} onShape={setCustomShape} />

          <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Palette className="h-4 w-4" />
              {t('particleColor')}
            </div>
            <div className="mb-3 flex flex-wrap gap-2">
              {colorChoices.map(color => (
                <button
                  key={color.id}
                  onClick={() => {
                    setSelectedColor(color);
                    setCustomColor(color.color);
                  }}
                  className={cn(
                    'h-8 w-8 rounded-full border transition hover:scale-105',
                    selectedColor.color === color.color ? 'border-white shadow-[0_0_18px_rgba(255,255,255,0.35)]' : 'border-white/18'
                  )}
                  style={{ backgroundColor: color.color }}
                  aria-label={`Use ${color.name}`}
                />
              ))}
            </div>
            <label className="flex items-center justify-between gap-3 text-xs text-white/60">
              {t('custom')}
              <input
                type="color"
                value={customColor}
                onChange={event => handleCustomColorChange(event.target.value)}
                className="h-9 w-14 cursor-pointer rounded-lg border border-white/10 bg-transparent"
              />
            </label>
          </div>

          <div className="mb-3 flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/12 bg-black/28 px-3 py-2 text-xs text-white/60">
            {isDemo ? (
              <>
                <Play className="h-4 w-4" />
                {t('demoMode')}
              </>
            ) : isLoading ? (
              <>
                <Camera className="h-4 w-4 animate-pulse" />
                {t('preparingCamera')}
              </>
            ) : error ? (
              <>
                <Camera className="h-4 w-4 text-rose-200" />
                {error}
              </>
            ) : (
              <>
                <Hand className={cn('h-4 w-4', gestureState.isDetected ? 'text-emerald-200' : 'text-white/35')} />
                {canAdvance
                  ? isWaiting
                    ? t('cameraReady', activeStep.signName)
                    : activeStep.guide
                  : activeStep.mode === 'final'
                    ? t('finalQuestion')
                    : t('waiting')}
              </>
            )}
          </div>

          <div className="mb-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white/58">
            {t('detected')}: <span className={cn('font-semibold', gestureState.isDetected ? 'text-emerald-200' : 'text-white/40')}>
              {gestureState.isDetected ? gestureState.gesture : t('noHand')}
            </span>
          </div>

          <button
            onClick={() => (trackingMode === 'camera' ? void restart() : setTrackingMode('camera'))}
            className="mb-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-4 text-xs font-semibold text-white/70 transition hover:border-white/30 hover:text-white"
          >
            {trackingMode === 'camera' ? <RotateCcw className="h-4 w-4" /> : <Video className="h-4 w-4" />}
            {trackingMode === 'camera' ? t('restartCamera') : t('switchToCamera')}
          </button>

          {activeStep.mode !== 'final' && (
            <button
              onClick={advanceManually}
              className="pointer-events-auto inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-white/16 bg-white px-5 py-3 text-sm font-semibold text-black shadow-[0_14px_50px_rgba(255,255,255,0.18)] transition hover:scale-[1.01] active:scale-[0.98]"
            >
              {stepIndex === 0 ? <ThumbsUp className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
              {activeStep.prompt ?? t('continue')}
            </button>
          )}
        </aside>
      </main>
      )}
    </div>
  );
};

export default Index;
