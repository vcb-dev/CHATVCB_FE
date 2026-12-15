// Internal module of react-filerobot-image-editor (pinned to 5.0.0-beta.159), no typings shipped for it.
// The editor applies the `translations` prop in an effect after its first render, so ImageEditor calls this
// before mounting to have Vietnamese labels on the first screen too.
declare module 'react-filerobot-image-editor/lib/utils/translator' {
  export function updateTranslations(translations?: Record<string, string>, language?: string): void;
}
