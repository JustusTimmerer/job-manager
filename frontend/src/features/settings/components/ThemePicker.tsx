import { THEME_LABELS, type ThemeSetting } from '../logic/theme';
import styles from './ThemePicker.module.css';

const THEMES: ThemeSetting[] = ['system', 'light', 'dark'];

interface ThemePickerProps {
  theme: ThemeSetting;
  onChange: (theme: ThemeSetting) => void;
}

export function ThemePicker({ theme, onChange }: ThemePickerProps) {
  return (
    <fieldset className={styles.themePicker}>
      <legend className={styles.legend}>Appearance</legend>
      {THEMES.map((option) => (
        <label key={option} className={styles.option}>
          <input
            className={styles.input}
            type="radio"
            name="theme"
            value={option}
            checked={theme === option}
            onChange={() => onChange(option)}
          />
          <span className={styles.text}>{THEME_LABELS[option]}</span>
        </label>
      ))}
    </fieldset>
  );
}
