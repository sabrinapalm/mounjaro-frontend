import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
export type ColorTheme = 'evergreen' | 'midnight';

const themeStorageKey = 'mounjaro-theme';
const colorThemeStorageKey = 'mounjaro-color-theme';

const themeColors: Record<ColorTheme, Record<Theme, string>> = {
  evergreen: {
    light: '#F2F2F7',
    dark: '#1C1C1E',
  },
  midnight: {
    light: '#F2F2F7',
    dark: '#1C1C1E',
  },
};

const getInitialColorTheme = (): ColorTheme => {
  const savedTheme = localStorage.getItem(colorThemeStorageKey);
  return savedTheme === 'evergreen' || savedTheme === 'midnight' ? savedTheme : 'evergreen';
};

const getInitialTheme = (): Theme => {
  const savedTheme = localStorage.getItem(themeStorageKey);

  if (savedTheme === 'light' || savedTheme === 'dark') {
    return savedTheme;
  }

  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  return prefersDark ? 'dark' : 'light';
};

const themeChangeEvent = 'tracksy-theme-change';

const dispatchThemeChange = () => {
  window.setTimeout(() => window.dispatchEvent(new Event(themeChangeEvent)), 0);
};

const updateThemeColorMeta = (color: string) => {
  let metaThemeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');

  if (!metaThemeColor) {
    metaThemeColor = document.createElement('meta');
    metaThemeColor.name = 'theme-color';
    document.head.appendChild(metaThemeColor);
  }

  metaThemeColor.content = color;
};

const updateBrandAssets = (theme: Theme, colorTheme: ColorTheme) => {
  const faviconByTheme: Record<ColorTheme, Record<Theme, string>> = {
    evergreen: {
      light: '/tracksy_favicon.svg',
      dark: '/tracksy_favicon.svg',
    },
    midnight: {
      light: '/tracksy_favicon_midnight.svg',
      dark: '/tracksy_favicon_midnight_dark.svg',
    },
  };
  const favicon = faviconByTheme[colorTheme][theme];

  let faviconLink = document.querySelector<HTMLLinkElement>(
    'link[rel="icon"][type="image/svg+xml"]'
  );
  if (!faviconLink) {
    faviconLink = document.createElement('link');
    faviconLink.rel = 'icon';
    faviconLink.type = 'image/svg+xml';
    document.head.appendChild(faviconLink);
  }
  faviconLink.href = favicon;
};

export const useTheme = () => {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [colorTheme, setColorTheme] = useState<ColorTheme>(getInitialColorTheme);

  useEffect(() => {
    const syncTheme = () => {
      setTheme(getInitialTheme());
      setColorTheme(getInitialColorTheme());
    };

    window.addEventListener(themeChangeEvent, syncTheme);
    window.addEventListener('storage', syncTheme);

    return () => {
      window.removeEventListener(themeChangeEvent, syncTheme);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.colorTheme = colorTheme;
    localStorage.setItem(themeStorageKey, theme);
    localStorage.setItem(colorThemeStorageKey, colorTheme);
    updateThemeColorMeta(themeColors[colorTheme][theme]);
    updateBrandAssets(theme, colorTheme);
  }, [theme, colorTheme]);

  const toggleTheme = () => {
    setMode(theme === 'dark' ? 'light' : 'dark');
  };

  const setMode = (nextTheme: Theme) => {
    setTheme(nextTheme);
    localStorage.setItem(themeStorageKey, nextTheme);
    dispatchThemeChange();
  };

  const setPalette = (nextColorTheme: ColorTheme) => {
    setColorTheme(nextColorTheme);
    localStorage.setItem(colorThemeStorageKey, nextColorTheme);
    dispatchThemeChange();
  };

  return {
    theme,
    colorTheme,
    toggleTheme,
    setMode,
    setPalette,
  };
};
