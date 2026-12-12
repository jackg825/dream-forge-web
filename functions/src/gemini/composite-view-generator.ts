/**
 * Composite View Generator
 *
 * Generates a 2x2 grid image with 4 orthographic views using the selected Gemini model.
 * This replaces the multi-view generator's 4 separate API calls with a single call,
 * requesting consistent appearance across all views.
 *
 * Output: a native-resolution square image containing:
 * - Top-left: FRONT view (0 degrees)
 * - Top-right: BACK view (180 degrees)
 * - Bottom-left: LEFT view (90 degrees)
 * - Bottom-right: RIGHT view (270 degrees)
 */

import axios from 'axios';
import * as functions from 'firebase-functions';
import type { GeminiResponse } from './types';
import type { ImageAnalysisResult } from '../rodin/types';
import { type StyleId, getStyleConfig, DEFAULT_STYLE } from '../config/styles';
import { cropCompositeView, type CropResult } from './image-cropper';
import {
  type GeminiImageModel, type GenerationColors,
  resolveGeminiImageModel, resolveGenerationColors, buildGenerationColorPrompt,
} from './generation-options';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/**
 * Options for composite view generation
 */
export interface CompositeViewOptions extends GenerationColors {
  geminiModel?: GeminiImageModel;
  userDescription?: string | null;
  imageAnalysis?: ImageAnalysisResult | null;
  selectedStyle?: StyleId;
}

/**
 * Result of composite view generation (after cropping)
 */
export interface CompositeViewResult {
  front: { imageBase64: string; mimeType: string };
  back: { imageBase64: string; mimeType: string };
  left: { imageBase64: string; mimeType: string };
  right: { imageBase64: string; mimeType: string };
}

/**
 * Build the composite view prompt
 */
function buildCompositePrompt(options: CompositeViewOptions, boardSize: number, colorCount: number): string {
  const viewSize = boardSize / 2;
  const style = getStyleConfig(options.selectedStyle || DEFAULT_STYLE);
  const { meshStyle, proportions, features } = style.promptModifiers;

  // Build subject description from analysis
  let subjectBlock = '';
  const description = options.userDescription || options.imageAnalysis?.promptDescription || options.imageAnalysis?.description;
  if (description) {
    subjectBlock = `
=== SUBJECT DESCRIPTION ===

${description}

Maintain this exact subject identity across all 4 views.

=== END SUBJECT DESCRIPTION ===
`;
  }

  return `Generate a 2x2 grid image showing 4 orthographic views of the SAME subject.

=== GRID LAYOUT (CRITICAL) ===

The output image MUST be exactly ${boardSize}x${boardSize} pixels, divided into 4 equal quadrants:

+-------------------+-------------------+
|   TOP-LEFT        |   TOP-RIGHT       |
|   FRONT VIEW      |   BACK VIEW       |
|   (0 degrees)     |   (180 degrees)   |
|   ${viewSize}x${viewSize}       |   ${viewSize}x${viewSize}       |
+-------------------+-------------------+
|   BOTTOM-LEFT     |   BOTTOM-RIGHT    |
|   LEFT VIEW       |   RIGHT VIEW      |
|   (90 degrees)    |   (270 degrees)   |
|   ${viewSize}x${viewSize}       |   ${viewSize}x${viewSize}       |
+-------------------+-------------------+

=== END GRID LAYOUT ===
${subjectBlock}
=== FIGURE STYLE: ${style.name.toUpperCase()} ===

**Target Style**: ${meshStyle}

**Proportions**: ${proportions}

**Feature Emphasis**: ${features}

${style.id === 'none' ? 'Preserve the original appearance and proportions.' : 'Render in cel-shaded style.'}
Use ${colorCount} distinct solid colors.
No gradients, no soft shadows - just clean blocks of flat color.
Each color zone has crisp, pixel-sharp edges.

=== END FIGURE STYLE ===

=== CONSISTENCY REQUIREMENTS (CRITICAL) ===

ALL 4 VIEWS MUST SHOW:
- The EXACT same subject (identical proportions, features, accessories)
- The EXACT same color palette (use identical hex colors across all views)
- The EXACT same art style
- The EXACT same level of detail and simplification
- ONLY the camera angle changes between views

DO NOT:
- Change any features between views
- Add or remove accessories between views
- Vary the color palette between views
- Change the art style between views

=== END CONSISTENCY REQUIREMENTS ===

=== VIEW SPECIFICATIONS ===

**FRONT (top-left quadrant)**:
- Camera at 6 o'clock position, looking at center
- Face and front body visible
- Both left and right sides symmetrically visible

**BACK (top-right quadrant)**:
- Camera at 12 o'clock position, looking at center
- Back of head/body visible
- NO face visible
- Tail visible if present

**LEFT (bottom-left quadrant)**:
- Camera at 3 o'clock position, looking at center
- Subject's LEFT side visible
- For characters: LEFT ear visible, nose points toward LEFT edge

**RIGHT (bottom-right quadrant)**:
- Camera at 9 o'clock position, looking at center
- Subject's RIGHT side visible
- For characters: RIGHT ear visible, nose points toward RIGHT edge

=== END VIEW SPECIFICATIONS ===

=== RENDERING REQUIREMENTS ===

- Each quadrant has pure white (#FFFFFF) background
- Keep the white background seamless. No dividers, labels, or borders.
- Orthographic projection (no perspective distortion)
- Subject centered in each quadrant, fills 90% of quadrant
- Completely flat lighting - no cast shadows, no highlights
- Output exactly ${boardSize}x${boardSize} pixels

=== END RENDERING REQUIREMENTS ===

Generate the 2x2 grid image now.`;
}

/**
 * Generate a composite view using the selected Gemini image model
 *
 * @param referenceImageBase64 - Base64 encoded reference image
 * @param mimeType - MIME type of the input image
 * @param options - Generation options
 * @returns Cropped view images ready for 3D generation
 */
export async function generateCompositeView(
  referenceImageBase64: string,
  mimeType: string,
  options: CompositeViewOptions = {}
): Promise<CompositeViewResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new functions.https.HttpsError(
      'failed-precondition',
      'Gemini API key not configured'
    );
  }

  const modelId = resolveGeminiImageModel(options.geminiModel);
  const colors = resolveGenerationColors({ ...options, colorPalette: options.colorPalette ?? options.imageAnalysis?.colorPalette });
  functions.logger.info('Starting composite view generation', {
    model: modelId,
    hasUserDescription: !!options.userDescription,
    hasImageAnalysis: !!options.imageAnalysis,
    selectedStyle: options.selectedStyle || DEFAULT_STYLE,
  });

  const boardSize = modelId === 'gemini-3-pro-image' ? 2048 : 1024;
  const prompt = `${buildCompositePrompt(options, boardSize, colors.colorCount)}\n\n${buildGenerationColorPrompt(colors)}`;

  // Request 2K only on models that support it; Flash keeps its native 1K output.
  const response = await axios.post<GeminiResponse>(
    `${GEMINI_API_BASE}/${modelId}:generateContent`,
    {
      contents: [
        {
          parts: [
            {
              inline_data: {
                mime_type: mimeType,
                data: referenceImageBase64,
              },
            },
            {
              text: prompt,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: {
          aspectRatio: '1:1',
          ...(modelId === 'gemini-3-pro-image' && { imageSize: '2K' }),
        },
      },
    },
    {
      headers: {
        'Content-Type': 'application/json',
      },
      params: {
        key: apiKey,
      },
      timeout: 120000, // 2 minute timeout for larger image
    }
  );

  // Check for errors
  if (response.data.error) {
    throw new functions.https.HttpsError(
      'internal',
      `Gemini API error: ${response.data.error.message}`
    );
  }

  if (response.data.promptFeedback?.blockReason) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      `Image blocked by safety filters: ${response.data.promptFeedback.blockReason}`
    );
  }

  // Extract image from response
  const candidate = response.data.candidates?.[0];
  if (!candidate) {
    throw new functions.https.HttpsError('internal', 'No candidates in response');
  }

  const parts = candidate.content?.parts || [];
  const imagePart = parts.find((p) => !p.thought && p.inlineData?.data);

  if (!imagePart) {
    const textPart = parts.find((p) => p.text);
    const textInfo = textPart ? ` Response: "${textPart.text?.substring(0, 200)}"` : '';
    throw new functions.https.HttpsError(
      'internal',
      `No image returned from Gemini.${textInfo}`
    );
  }

  const compositeBase64 = imagePart.inlineData!.data;
  const compositeBuffer = Buffer.from(compositeBase64, 'base64');

  functions.logger.info('Composite image received, cropping...', {
    bufferSize: compositeBuffer.length,
  });

  // Crop into 4 views
  const cropped: CropResult = await cropCompositeView(compositeBuffer);

  // Convert buffers back to base64
  const result: CompositeViewResult = {
    front: {
      imageBase64: cropped.front.toString('base64'),
      mimeType: 'image/png',
    },
    back: {
      imageBase64: cropped.back.toString('base64'),
      mimeType: 'image/png',
    },
    left: {
      imageBase64: cropped.left.toString('base64'),
      mimeType: 'image/png',
    },
    right: {
      imageBase64: cropped.right.toString('base64'),
      mimeType: 'image/png',
    },
  };

  functions.logger.info('Composite view generation complete', {
    frontSize: result.front.imageBase64.length,
    backSize: result.back.imageBase64.length,
    leftSize: result.left.imageBase64.length,
    rightSize: result.right.imageBase64.length,
  });

  return result;
}
