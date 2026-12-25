/**
 * Helpers for video prompt formatting and text suppression.
 * Video models (like Google Veo) hallucinate distorted typography when given text,
 * dialogue, or caption instructions in the visual prompt.
 * These utilities ensure video prompts describe purely visual cinematography
 * while voiceovers and captions remain reserved for audio and subtitle tracks.
 */

export const VIDEO_NO_TEXT_DIRECTIVE =
  'Clean cinematic visual footage only. Strictly no text, no subtitles, no captions, no typography, no words, no letters, no watermark, no logos on screen.';

export const VIDEO_NO_TEXT_NEGATIVE_PROMPT =
  'text, typography, words, letters, subtitles, captions, watermark, logo, title cards, overlaid text, lower thirds, labels, signage text, font, writing, quote text, speech bubbles, gibberish letters';

/**
 * Sanitizes a video prompt so that video generation models generate clean
 * cinematic footage without hallucinating visual text, subtitles, or words on screen.
 * Voiceover / dialogue lines must NOT be placed inside the visual prompt.
 *
 * @param {string} prompt
 * @returns {string}
 */
export function cleanVideoPrompt(prompt) {
  if (!prompt || typeof prompt !== 'string') return '';

  let cleaned = prompt
    // Strip accidental on-screen text / dialogue lines / caption markers
    .replace(/(?:^|\n|\.\s+)(?:on-screen\s*(?:moment|text|hook|quote|caption|line)|captions?|subtitles?|voiceover|dialogue|spoken\s*line):\s*["'][^"']*["']/gi, '')
    .replace(/(?:^|\n|\.\s+)(?:on-screen\s*(?:moment|text|hook|quote|caption|line)|captions?|subtitles?|voiceover|dialogue|spoken\s*line):\s*[^\n\r.]+/gi, '')
    // Strip "with text reading '...'" or "showing the words '...'"
    .replace(/\b(?:with\s+(?:the\s+)?text(?:\s+reading)?|reading|saying|text\s+reading|displaying\s+the\s+words?|showing\s+the\s+words?)\s+["'][^"']+["']/gi, '')
    .trim();

  // Normalize excessive whitespace
  cleaned = cleaned.replace(/[ \t]{2,}/g, ' ').replace(/\n{2,}/g, '\n').trim();

  // Check if a text suppression directive is already present
  const lower = cleaned.toLowerCase();
  if (
    lower.includes('no text') ||
    lower.includes('no subtitles') ||
    lower.includes('no words') ||
    lower.includes('strictly visual only')
  ) {
    return cleaned;
  }

  // Append visual-only text-suppression directive
  return cleaned ? `${cleaned}. ${VIDEO_NO_TEXT_DIRECTIVE}` : VIDEO_NO_TEXT_DIRECTIVE;
}
