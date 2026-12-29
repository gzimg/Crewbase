import { useEffect, useState } from "react";
import { useRecoilState } from "recoil";
import { themeState } from "@/state/theme";
import { IconMoon, IconSun } from "@tabler/icons-react";

/** The site-wide light/dark switch. `round` gives the landing page's round button. */
const ThemeToggle = ({ round = false }: { round?: boolean }) => {
  const [theme, setTheme] = useRecoilState(themeState);
  // Render a neutral state until the browser's saved theme is known, so the
  // server and browser output match (no hydration warning, no icon flicker).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const toggleTheme = () => {
    const newTheme = theme === "dark" ? "light" : "dark";
    setTheme(newTheme);
    try {
      localStorage.setItem("theme", newTheme);
    } catch {}
  };

  const dark = !mounted || theme === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      onClick={toggleTheme}
      className={
        round
          ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#3c433e] ring-1 ring-black/[0.07] hover:text-black dark:bg-white/[0.06] dark:text-[#c9d2cb] dark:ring-white/[0.08] dark:hover:text-white"
          : "rounded-full p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
      }
      title={label}
      aria-label={label}
    >
      {dark ? <IconSun className="h-[18px] w-[18px]" /> : <IconMoon className="h-[18px] w-[18px]" />}
    </button>
  );
};

export default ThemeToggle;
