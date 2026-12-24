import type { BlockEditProps } from '@wordpress/blocks';
import type { RichTextData } from '@wordpress/rich-text';

export interface VideoTrack {
	id?: number;
	src: string;
	label: string;
	srcLang: string;
	kind: string;
	default?: boolean;
}

export interface VideoAttributes extends Record< string, unknown > {
	autoplay?: boolean;
	caption?: string | RichTextData;
	controls: boolean;
	id?: number;
	loop?: boolean;
	muted?: boolean;
	poster?: string;
	preload: string;
	blob?: string;
	src?: string;
	width?: number;
	height?: number;
	playsInline?: boolean;
	tracks: VideoTrack[];
}

export interface TracksProps {
	tracks?: VideoTrack[];
}

export interface TrackListProps {
	tracks: VideoTrack[];
	onEditPress: ( index: number ) => void;
}

export interface SingleTrackEditorProps {
	track: VideoTrack;
	onChange: ( track: VideoTrack ) => void;
	onClose: () => void;
	onRemove: () => void;
	allowSettingDefault?: boolean;
}

export interface TracksEditorProps {
	tracks?: VideoTrack[];
	onChange: ( tracks: VideoTrack[] ) => void;
}

export interface MediaTrackItem {
	id?: number;
	title?: string;
	url: string;
}

export interface VideoSettingsProps {
	setAttributes: BlockEditProps< VideoAttributes >[ 'setAttributes' ];
	attributes: VideoAttributes;
}

export interface MediaVideo {
	id?: number;
	url?: string;
	image?: { src?: string };
	icon?: string;
	caption?: string;
	media_details?: { optimized_video?: string };
}

export interface VideoAttachmentRecord {
	source_url?: string;
	mime_type?: string;
	media_details?: { optimized_video?: string };
}
