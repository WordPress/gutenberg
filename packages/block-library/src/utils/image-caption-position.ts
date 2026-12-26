export type ImageCaptionPosition = 'overlay' | 'outside';

export function isValidImageCaptionPosition(
	value: unknown
): value is ImageCaptionPosition {
	return value === 'overlay' || value === 'outside';
}

export function getGalleryCaptionPosition(
	basePosition: unknown,
	viewportPosition?: unknown
): ImageCaptionPosition {
	if ( isValidImageCaptionPosition( viewportPosition ) ) {
		return viewportPosition;
	}
	return basePosition === 'outside' ? 'outside' : 'overlay';
}
