import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export function initTheme() {
  const saved = localStorage.getItem('jkt_theme') || 'light';
  document.documentElement.classList.toggle('dark', saved === 'dark');
  return saved;
}

export function ThemeToggle({ darkHeader = false, className = '' }) {
  const [theme, setTheme] = useState(() => initTheme());

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('jkt_theme', theme);
  }, [theme]);

  const toggle = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
        darkHeader
          ? 'border-slate-700 bg-slate-900 text-amber-300 hover:bg-slate-800'
          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700'
      } ${className}`}
    >
      {theme === 'dark' ? (
        <>
          <Sun className="h-3.5 w-3.5 text-amber-300" />
          <span className="hidden sm:inline">Light</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-slate-600 dark:text-amber-300" />
          <span className="hidden sm:inline">Dark</span>
        </>
      )}
    </button>
  );
}
