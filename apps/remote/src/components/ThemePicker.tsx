import { useState } from 'preact/hooks';
import { applyTheme, loadTheme, saveTheme, THEMES, type ThemeId } from '../theme';

/** The "Theme" section of the Account sheet: one swatch per theme, applied and saved on tap. */
export function ThemePicker() {
  const [theme, setTheme] = useState(loadTheme);
  const choose = (id: ThemeId) => {
    saveTheme(id);
    applyTheme(id);
    setTheme(id);
  };
  return (
    <>
      <p class="sheet-label" id="theme-label">
        Theme
      </p>
      <div class="theme-picker" role="radiogroup" aria-labelledby="theme-label">
        {THEMES.map((t) => (
          <label key={t.id} class="theme-option">
            <input type="radio" name="theme" value={t.id} checked={theme === t.id} onChange={() => choose(t.id)} />
            <span class="theme-swatch" style={{ background: t.bg }} aria-hidden="true">
              <i style={{ background: t.accent }} />
            </span>
            <span>{t.label}</span>
          </label>
        ))}
      </div>
      <div class="sheet-divider" />
    </>
  );
}
