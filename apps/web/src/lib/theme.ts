export const THEME_COOKIE = "tp-theme";

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const isTheme = (value: unknown): value is Theme => THEMES.some((theme) => theme === value);

export const themeLabel: Record<Theme, string> = { system: "Igual ao celular", light: "Claro", dark: "Escuro" };
