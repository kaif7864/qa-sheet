export type ThemeMode = 'light' | 'dark' | 'system';
export type TableDensity = 'comfortable' | 'compact';

export interface AppSettings {
  theme: ThemeMode;
  density: TableDensity;
  autoSaveCloud: boolean;
  autoUploadImages: boolean;
  showPresence: boolean;
  defaultFirstStatusTag: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  density: 'comfortable',
  autoSaveCloud: true,
  autoUploadImages: true,
  showPresence: true,
  defaultFirstStatusTag: true,
};

const STORAGE_KEY = 'qa_studio_settings_v1';

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
