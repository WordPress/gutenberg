/**
 * Unique identifier for a media item being processed.
 */
export type ItemId = string;

/**
 * Metadata read from an input video file, used to decide whether the video is
 * already web-safe or needs transcoding.
 */
export interface VideoMetadata {
	/** The video codec of the primary track (e.g. 'avc', 'vp9'), or null. */
	codec: string | null;
	/** Display width in pixels. */
	width: number;
	/** Display height in pixels. */
	height: number;
}
