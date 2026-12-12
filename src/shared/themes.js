(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PomoThemes = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const THEMES = {
    dark: {
      id: 'dark',
      name: '默认深色',
      isDark: true,
      bg: '#1b1c20',
      surface: '#24262c',
      surfaceHover: '#2e3139',
      text: '#e8e8ea',
      muted: '#8e929c',
      border: '#32353e',
      ringTrack: '#2d3038',
      phases: {
        focus: '#e5484d',
        short: '#30a46c',
        long: '#3e63dd'
      }
    },
    light: {
      id: 'light',
      name: '浅色',
      isDark: false,
      bg: '#f7f7f8',
      surface: '#ffffff',
      surfaceHover: '#ededf0',
      text: '#1c1e24',
      muted: '#666a73',
      border: '#e2e3e8',
      ringTrack: '#e4e5ea',
      phases: {
        focus: '#e5484d',
        short: '#299764',
        long: '#3e63dd'
      }
    },
    nord: {
      id: 'nord',
      name: 'Nord',
      isDark: true,
      bg: '#2e3440',
      surface: '#3b4252',
      surfaceHover: '#434c5e',
      text: '#eceff4',
      muted: '#a5b1c2',
      border: '#4c566a',
      ringTrack: '#434c5e',
      phases: {
        focus: '#bf616a',
        short: '#a3be8c',
        long: '#81a1c1'
      }
    },
    dracula: {
      id: 'dracula',
      name: 'Dracula',
      isDark: true,
      bg: '#282a36',
      surface: '#343746',
      surfaceHover: '#44475a',
      text: '#f8f8f2',
      muted: '#9ba3c7',
      border: '#44475a',
      ringTrack: '#44475a',
      phases: {
        focus: '#ff5555',
        short: '#50fa7b',
        long: '#8be9fd'
      }
    },
    catppuccin: {
      id: 'catppuccin',
      name: 'Catppuccin Mocha',
      isDark: true,
      bg: '#1e1e2e',
      surface: '#28283d',
      surfaceHover: '#313244',
      text: '#cdd6f4',
      muted: '#a6adc8',
      border: '#3b3d54',
      ringTrack: '#313244',
      phases: {
        focus: '#f38ba8',
        short: '#a6e3a1',
        long: '#89b4fa'
      }
    }
  };

  function resolveTheme(themeId, followSystem, systemIsDark) {
    if (followSystem && !systemIsDark) {
      return THEMES.light;
    }
    if (followSystem && systemIsDark && themeId === 'light') {
      return THEMES.dark;
    }
    return THEMES[themeId] || THEMES.dark;
  }

  return { THEMES, resolveTheme };
}));
