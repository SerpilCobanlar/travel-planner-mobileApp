/**
 * Tripath's web pages on GitHub Pages (the repo's `site/` folder). They move
 * to our own domain with #65; then only this file changes (plus App Links).
 */
export const SITE_URL = 'https://serpilcobanlar.github.io/travel-planner-mobileApp/';

/**
 * The https page an invite link opens (#82); it hands the token to the app.
 * The page speaks the language the invitation message was written in.
 */
export function joinPageUrl(token: string, language: 'tr' | 'en'): string {
  return `${SITE_URL}join.html?t=${encodeURIComponent(token)}&lang=${language}`;
}
