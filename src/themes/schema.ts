import { z } from "zod";

const hexOrColor = z
  .string()
  .trim()
  .min(3)
  .max(64)
  .regex(/^(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))$/, "Cor inválida");

export const themeTokensSchema = z.object({
  // Surfaces & layout
  bgDeep: hexOrColor,
  bg: hexOrColor,
  bgSecondary: hexOrColor,
  surface: hexOrColor,
  surfaceHover: hexOrColor,
  border: hexOrColor,
  borderStrong: hexOrColor,

  // Text
  textStrong: hexOrColor,
  text: hexOrColor,
  textMuted: hexOrColor,
  textSubtle: hexOrColor,

  // Brand & semantic accents
  primary: hexOrColor,
  primaryHover: hexOrColor,
  primarySoft: hexOrColor,
  primaryText: hexOrColor,
  accent: hexOrColor,
  brandFrom: hexOrColor,
  brandTo: hexOrColor,
  success: hexOrColor,
  successHover: hexOrColor,
  danger: hexOrColor,
  warning: hexOrColor,
  info: hexOrColor,
  branchCurrent: hexOrColor,
  branchSecondary: hexOrColor,
  merge: hexOrColor,
  rebase: hexOrColor,

  // Scrollbars
  scrollbar: hexOrColor,
  scrollbarHover: hexOrColor,

  // Code / Diff / Graph
  codeBg: hexOrColor,
  syntaxComment: hexOrColor,
  syntaxString: hexOrColor,
  syntaxKeyword: hexOrColor,
  syntaxNumber: hexOrColor,
  syntaxPunct: hexOrColor,
  syntaxTag: hexOrColor,
  syntaxAttr: hexOrColor,
  syntaxType: hexOrColor,
  syntaxFunc: hexOrColor,
  syntaxPlain: hexOrColor,

  // Graph lanes (7 colors)
  graphLanes: z.tuple([
    hexOrColor,
    hexOrColor,
    hexOrColor,
    hexOrColor,
    hexOrColor,
    hexOrColor,
    hexOrColor,
  ]),
});

export const terminalThemeSchema = z.object({
  background: hexOrColor,
  foreground: hexOrColor,
  cursor: hexOrColor,
  cursorAccent: hexOrColor,
  selectionBackground: hexOrColor,
  selectionForeground: hexOrColor,
  black: hexOrColor,
  red: hexOrColor,
  green: hexOrColor,
  yellow: hexOrColor,
  blue: hexOrColor,
  magenta: hexOrColor,
  cyan: hexOrColor,
  white: hexOrColor,
  brightBlack: hexOrColor,
  brightRed: hexOrColor,
  brightGreen: hexOrColor,
  brightYellow: hexOrColor,
  brightBlue: hexOrColor,
  brightMagenta: hexOrColor,
  brightCyan: hexOrColor,
  brightWhite: hexOrColor,
});

export const themeDefinitionSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9-_]*$/, "ID deve conter apenas letras minúsculas, números, - e _"),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(200).optional(),
  author: z.string().trim().max(80).optional(),
  appearance: z.enum(["dark", "light"]),
  tokens: themeTokensSchema,
  terminal: terminalThemeSchema,
});

export type ThemeTokens = z.infer<typeof themeTokensSchema>;
export type TerminalTheme = z.infer<typeof terminalThemeSchema>;
export type ThemeDefinition = z.infer<typeof themeDefinitionSchema> & {
  builtin?: boolean;
  source?: "builtin" | "custom" | "plugin";
};
