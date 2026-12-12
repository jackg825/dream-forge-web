import type { ViewGenerationModel } from '../config/tiers';
import type { PipelineMeshAngle, ViewAngle } from '../rodin/types';
export type GeminiImageModel = ViewGenerationModel | 'gemini-2.5-flash';
export declare const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-image";
export declare function normalizeGeminiViewModel(model?: unknown): ViewGenerationModel;
export declare function resolveGeminiImageModel(model?: GeminiImageModel): string;
export interface GenerationColors {
    colorCount?: number;
    colorPalette?: string[];
}
export declare function resolveGenerationColors(options: GenerationColors): Required<GenerationColors>;
export declare function buildGenerationColorPrompt({ colorCount, colorPalette }: Required<GenerationColors>): string;
export declare function assertSupportedReferenceAngle(angle: ViewAngle): asserts angle is PipelineMeshAngle;
