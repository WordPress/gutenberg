/**
 * The image editor. Export only what a consumer imports, so files in
 * `core/` and `react/` do not become supported API by accident.
 */

// The canvas, its controller and the state.
export { ImageEditorCanvas } from './react/components';
export type { ImageEditorCanvasProps } from './react/components';
export { useImageEditor, createImageEditorState } from './react/hooks';
export type {
	CreateImageEditorStateOptions,
	ImageEditorController,
	ImageEditorOptions,
} from './react/hooks';

// The crop in source pixels, for numeric crop controls and for setting a
// crop from code.
export { useCropGeometry } from './react/hooks';
export type { UseCropGeometryReturn } from './react/hooks';
export {
	applyCropEdit,
	clampCropPixelRectToBounds,
	cropPixelRectToNormalizedRect,
	getCropPixelRect,
	validateCropPixelRectAgainstBounds,
} from './core/crop-geometry';
export type {
	CropEditField,
	CropPixelRect,
	CropPixelRectBounds,
	CropPixelRectCheck,
	CropPixelRectInput,
	CropPixelRectViolation,
} from './core/crop-geometry';

// Fine rotation: the angle either side of a quarter turn, and how it maps
// to the rotation in the state.
export { fineRotation } from './core/fine-rotation';
export type {
	Flip,
	ImageEditorState,
	NormalizedPoint,
	NormalizedRect,
	Size,
} from './core/types';
export { areImageEditorStatesEqual } from './core/state';

// The edit, described against the loaded image, and the size it produces.
export { getOutputSize } from './get-output-size';
export { getImageEdit } from './get-image-edit';
export type { ImageEdit } from './get-image-edit';
export { mapImageEdit } from './map-image-edit';
export { applyImageEdit } from './apply-image-edit';
export type {
	ApplyImageEditOptions,
	ApplyImageEditResult,
	ImageEditRejection,
} from './apply-image-edit';

// Export the edited image as a file, in the browser.
export { exportImage } from './export-image';
export type { ExportImageOptions } from './export-image';
