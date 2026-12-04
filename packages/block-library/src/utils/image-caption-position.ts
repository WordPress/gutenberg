export type ImageCaptionPosition = 'overlay' | 'outside';

export function isValidImageCaptionPosition(
	value: unknown
): value is ImageCaptionPosition {
	return value === 'overlay' || value === 'outside';
}
