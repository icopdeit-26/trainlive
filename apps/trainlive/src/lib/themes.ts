export const THEME_PRESET_IDS = ['teal', 'indigo', 'crimson', 'emerald', 'amber', 'ocean'] as const;
export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];

export type ThemePreset = {
  id: ThemePresetId;
  name: string;
  description: string;
  swatchDark: string;
  swatchPrimary: string;
  swatchAccent: string;
};

export type TrainingThemeTemplate = {
  id: string;
  label: string;
  trainingTitle: string;
  trainingSubtitle: string;
  themePreset: ThemePresetId;
};

export type ClassThemeBranding = {
  clientName: string;
  trainingTitle: string;
  trainingSubtitle: string;
  themePreset: ThemePresetId;
};

export const DEFAULT_TRAINING_SUBTITLE =
  'Setiap pertanyaan adalah kesempatan belajar. Ikuti aktivitas, bagikan ide, dan raih poin terbaikmu.';

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'teal',
    name: 'Trust Teal',
    description: 'Kepercayaan, tata kelola & layanan nasabah',
    swatchDark: '#082338',
    swatchPrimary: '#0f766e',
    swatchAccent: '#5eead4'
  },
  {
    id: 'indigo',
    name: 'Executive Indigo',
    description: 'Kepemimpinan, strategi & manajemen tim',
    swatchDark: '#12183a',
    swatchPrimary: '#4338ca',
    swatchAccent: '#a5b4fc'
  },
  {
    id: 'crimson',
    name: 'Cyber & Risk',
    description: 'Keamanan siber, anti-fraud & manajemen risiko',
    swatchDark: '#260d18',
    swatchPrimary: '#b91c1c',
    swatchAccent: '#fda4af'
  },
  {
    id: 'emerald',
    name: 'Growth Emerald',
    description: 'Pertumbuhan bisnis, penjualan & ESG',
    swatchDark: '#07261c',
    swatchPrimary: '#047857',
    swatchAccent: '#6ee7b7'
  },
  {
    id: 'amber',
    name: 'Service Gold',
    description: 'Service excellence, budaya kerja & hospitality',
    swatchDark: '#261708',
    swatchPrimary: '#b45309',
    swatchAccent: '#fcd34d'
  },
  {
    id: 'ocean',
    name: 'Digital Ocean',
    description: 'Transformasi digital, data & literasi AI',
    swatchDark: '#07223d',
    swatchPrimary: '#0369a1',
    swatchAccent: '#7dd3fc'
  }
];

export const TRAINING_THEME_TEMPLATES: readonly TrainingThemeTemplate[] = [
  {
    id: 'customer-trust',
    label: 'Customer Trust',
    trainingTitle: 'Customer Trust Challenge',
    trainingSubtitle:
      'Setiap pertanyaan adalah kesempatan belajar. Ikuti aktivitas, bagikan ide, dan raih poin terbaikmu.',
    themePreset: 'teal'
  },
  {
    id: 'cybersecurity',
    label: 'Cybersecurity',
    trainingTitle: 'Cybersecurity & Data Protection',
    trainingSubtitle:
      'Lindungi data nasabah dan keandalan sistem kerja melalui keputusan digital yang tepat.',
    themePreset: 'crimson'
  },
  {
    id: 'leadership',
    label: 'Leadership',
    trainingTitle: 'Leadership & Coaching Mastery',
    trainingSubtitle:
      'Bangun kepemimpinan adaptif lewat studi kasus nyata, diskusi tim, dan refleksi terukur.',
    themePreset: 'indigo'
  },
  {
    id: 'service-excellence',
    label: 'Service Excellence',
    trainingTitle: 'Service Excellence & Customer Experience',
    trainingSubtitle:
      'Hadirkan layanan yang tulus, konsisten, dan berkesan di setiap titik interaksi pelanggan.',
    themePreset: 'amber'
  },
  {
    id: 'esg-growth',
    label: 'ESG & Bisnis',
    trainingTitle: 'Sustainable Growth & Sales Mastery',
    trainingSubtitle:
      'Dorong pertumbuhan bisnis berkelanjutan dengan solusi yang selaras kebutuhan klien.',
    themePreset: 'emerald'
  },
  {
    id: 'digital-ai',
    label: 'Digital & AI',
    trainingTitle: 'Digital Transformation & AI Readiness',
    trainingSubtitle:
      'Kuasai cara kerja digital dan pemanfaatan AI secara aman, etis, dan produktif.',
    themePreset: 'ocean'
  }
];

export function isThemePresetId(value: unknown): value is ThemePresetId {
  return typeof value === 'string' && (THEME_PRESET_IDS as readonly string[]).includes(value);
}

export function normalizeThemePreset(value: unknown): ThemePresetId {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (isThemePresetId(normalized)) return normalized;
  }
  return 'teal';
}
