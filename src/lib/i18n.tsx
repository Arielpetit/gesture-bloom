import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Lang = 'en' | 'fr';
/** A piece of text in both languages. */
export type L = { en: string; fr: string };

const KEY = 'gesture-bloom:lang';

const UI = {
  settings: { en: 'Settings', fr: 'Réglages' },
  openSettings: { en: 'Open settings', fr: 'Ouvrir les réglages' },
  closeSidebar: { en: 'Close sidebar', fr: 'Fermer le panneau' },
  goFullscreen: { en: 'Go Fullscreen', fr: 'Plein écran' },
  exitFullscreen: { en: 'Exit Full', fr: 'Quitter' },
  play: { en: 'Play', fr: 'Lecture' },
  stop: { en: 'Stop', fr: 'Stop' },
  playMusic: { en: 'Play music', fr: 'Lancer la musique' },
  stopMusic: { en: 'Stop music', fr: 'Arrêter la musique' },
  guide: { en: 'Guide', fr: 'Guide' },
  proposalFlow: { en: 'The story', fr: 'L’histoire' },
  signNow: { en: 'Sign to make now', fr: 'Signe à faire maintenant' },
  finalMoment: { en: 'Final moment', fr: 'Moment final' },
  now: { en: 'Now', fr: 'Maintenant' },
  next: { en: 'Next', fr: 'Suivant' },
  previous: { en: 'Previous', fr: 'Précédent' },
  particleColor: { en: 'Particle color', fr: 'Couleur des particules' },
  custom: { en: 'Custom', fr: 'Personnalisée' },
  preparingCamera: { en: 'Preparing camera…', fr: 'Préparation de la caméra…' },
  cameraReady: { en: 'Camera ready: {x}', fr: 'Caméra prête : {x}' },
  finalQuestion: { en: 'Final question', fr: 'Question finale' },
  waiting: { en: 'Waiting', fr: 'En attente' },
  detected: { en: 'Detected', fr: 'Détecté' },
  noHand: { en: 'no hand', fr: 'pas de main' },
  restartCamera: { en: 'Restart camera', fr: 'Relancer la caméra' },
  switchToCamera: { en: 'Switch to camera', fr: 'Passer à la caméra' },
  demoMode: { en: 'Demo mode: a virtual hand is playing', fr: 'Mode démo : une main virtuelle joue' },
  continue: { en: 'Continue', fr: 'Continuer' },
  showToContinue: { en: 'Show the {x} to continue', fr: 'Fais le {x} pour continuer' },
  dropImage: { en: 'Drop the image to turn it into particles', fr: 'Dépose l’image pour la transformer en particules' },
  storyNav: { en: 'Story navigation', fr: 'Navigation de l’histoire' },
  portraitAlt: { en: 'Portrait of Joys made of glowing particles', fr: 'Portrait de Joys en particules lumineuses' },
  language: { en: 'Language', fr: 'Langue' },
  // Gentle reassurance if she has not answered the question yet
  takeTime: { en: 'Hey… take your time ❤️', fr: 'Hé… prends ton temps ❤️' },
  noRush: { en: 'No rush. I’m right here.', fr: 'Rien ne presse. Je suis là.' },
  // Landing
  landingText: {
    en: 'Shape thousands of glowing particles with your bare hands. Open, close, point and sign — the light follows.',
    fr: 'Façonne des milliers de particules lumineuses avec tes mains. Ouvre, ferme, pointe, fais des signes — la lumière suit.',
  },
  allowCamera: { en: 'Allow camera & begin', fr: 'Autoriser la caméra et commencer' },
  watchDemo: { en: 'Watch demo, no camera', fr: 'Voir la démo, sans caméra' },
  privacy: { en: 'Video never leaves your device. Tracking runs locally.', fr: 'La vidéo ne quitte jamais ton appareil. Tout est traité localement.' },
  // Gesture feedback
  showHand: { en: '✋ Show your hand to the camera', fr: '✋ Montre ta main à la caméra' },
  recognised: { en: 'Gesture recognised: {x}', fr: 'Geste reconnu : {x}' },
  handNotVisible: { en: 'Hand not visible', fr: 'Main non visible' },
  // Music
  music: { en: 'Music', fr: 'Musique' },
  chooseMusic: { en: 'Choose music', fr: 'Choisir la musique' },
  ourSong: { en: 'Our song', fr: 'Notre chanson' },
  fromDevice: { en: 'Choose a song from your device', fr: 'Choisir une chanson sur ton appareil' },
  yourDevice: { en: 'From your device', fr: 'Depuis ton appareil' },
  // Create
  makeOwn: { en: 'Make your own', fr: 'Crée le tien' },
  backToStory: { en: 'Back to story', fr: 'Retour à l’histoire' },
  typeWord: { en: 'Type a word…', fr: 'Écris un mot…' },
  wordLabel: { en: 'Word for the particles', fr: 'Mot pour les particules' },
  form: { en: 'Form', fr: 'Former' },
  pickImage: { en: 'Pick or drop an image', fr: 'Choisis ou dépose une image' },
  readingImage: { en: 'Reading image…', fr: 'Lecture de l’image…' },
  // Record
  screenshot: { en: 'Save screenshot', fr: 'Enregistrer une capture' },
  recordClip: { en: 'Record a {x} second clip', fr: 'Enregistrer un clip de {x} secondes' },
  stopRecording: { en: 'Stop recording', fr: 'Arrêter l’enregistrement' },
  clip: { en: 'Clip', fr: 'Clip' },
  // Camera preview
  showPreview: { en: 'Show camera preview', fr: 'Afficher la caméra' },
  hidePreview: { en: 'Hide camera preview', fr: 'Masquer la caméra' },
} satisfies Record<string, L>;

export type UiKey = keyof typeof UI;

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** UI string, with optional {x} substitution. */
  t: (key: UiKey, x?: string | number) => string;
  /** Pick the current language from a bilingual value. */
  tr: (l: L) => string;
};

const LangContext = createContext<Ctx | null>(null);

const initialLang = (): Lang => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'fr') return saved;
  } catch {
    /* storage blocked */
  }
  return 'en';
};

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* choice lasts for this visit only */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<Ctx>(
    () => ({
      lang,
      setLang,
      t: (key, x) => UI[key][lang].replace('{x}', x === undefined ? '' : String(x)),
      tr: l => l[lang],
    }),
    [lang, setLang]
  );

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error('useLang must be used inside <LangProvider>');
  return ctx;
}
