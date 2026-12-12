import * as functions from 'firebase-functions/v1';
import type { ViewGenerationModel } from '../config/tiers';
import type { PipelineMeshAngle, ViewAngle } from '../rodin/types';

export type GeminiImageModel = ViewGenerationModel | 'gemini-2.5-flash';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-image';

export function normalizeGeminiViewModel(model: unknown = DEFAULT_GEMINI_MODEL): ViewGenerationModel {
  if (model === 'gemini-2.5-flash') return DEFAULT_GEMINI_MODEL;
  if (model === DEFAULT_GEMINI_MODEL || model === 'gemini-3-pro-image-preview') return model;
  throw new functions.https.HttpsError('invalid-argument', 'Invalid Gemini image model');
}

export function resolveGeminiImageModel(model?: GeminiImageModel): string {
  // Keep the saved UI setting and premium access checks when routing to the stable model.
  const id = normalizeGeminiViewModel(model);
  return id === 'gemini-3-pro-image-preview' ? 'gemini-3-pro-image' : id;
}

export interface GenerationColors {
  colorCount?: number;
  colorPalette?: string[];
}

export function resolveGenerationColors(options: GenerationColors): Required<GenerationColors> {
  const palette = options.colorPalette ?? [];
  if (!Array.isArray(palette) || palette.length > 12 || palette.some(
    (color) => typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)
  )) {
    throw new functions.https.HttpsError('invalid-argument', 'Use up to 12 valid HEX colors');
  }
  const colorCount = options.colorCount ?? 7;
  const minimum = palette.length ? 1 : 3;
  if (!Number.isInteger(colorCount) || colorCount < minimum || colorCount > 12) {
    throw new functions.https.HttpsError('invalid-argument', `Color count must be between ${minimum} and 12`);
  }
  // Edited swatches are the final choice; adding/removing a swatch changes the count.
  const colorPalette = [...new Set(palette.map((color) => color.toUpperCase()))];
  return { colorCount: colorPalette.length || colorCount, colorPalette };
}

export function buildGenerationColorPrompt({ colorCount, colorPalette }: Required<GenerationColors>): string {
  return `=== USER COLOR REQUIREMENTS ===
Use ${colorCount} subject colors.${colorPalette.length ? ` Use ONLY these subject colors: ${colorPalette.join(', ')}. Preserve their assignments to the subject's features.` : ''}
The white background is separate from the subject palette.
These user-selected colors take precedence over colors inferred from the reference photo.
=== END USER COLOR REQUIREMENTS ===`;
}

export function assertSupportedReferenceAngle(angle: ViewAngle): asserts angle is PipelineMeshAngle {
  if (!['front', 'back', 'left', 'right'].includes(angle)) {
    throw new functions.https.HttpsError(
      'failed-precondition',
      'Top-view references are not supported yet. Upload a front or side photo and analyze it again.'
    );
  }
}
