import { LuMoon, LuSun } from 'react-icons/lu';
import './Header.css';
import TracksyLogo from '/tracksy_logo.svg';
import TracksyLogoDark from '/tracksy_logo_dark_mode.svg';
import type { ColorTheme } from '../hooks/useTheme';

interface HeaderProps {
  theme: 'light' | 'dark';
  colorTheme: ColorTheme;
  onToggleTheme: () => void;
}

export const Header = ({ theme, colorTheme, onToggleTheme }: HeaderProps) => {
  const isDark = theme === 'dark';
  const logoSrc =
    colorTheme === 'midnight'
      ? isDark
        ? '/tracksy_logo_midnight_dark.svg'
        : '/tracksy_logo_midnight.svg'
      : isDark
        ? TracksyLogoDark
        : TracksyLogo;

  return (
    <header className='header'>
      <div className='header-container'>
        <div className='header-brand'>
          <div className='header-logo-container'>
            <img key={logoSrc} src={logoSrc} alt='Tracksy' className='header-logo-image' />
          </div>
        </div>

        <nav className='header-nav' aria-label='Header navigation'>
          <button
            type='button'
            className='nav-button nav-button--theme'
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? (
              <LuSun size={20} aria-hidden='true' />
            ) : (
              <LuMoon size={20} aria-hidden='true' />
            )}
          </button>
        </nav>
      </div>
    </header>
  );
};
