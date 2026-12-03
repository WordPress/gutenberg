import type { BlockEditProps, BlockSaveProps } from '@wordpress/blocks';
import type { PlaylistTrackAttributes } from '../playlist-track/types';

export type WaveformStyle =
	'bars' | 'mirror' | 'line' | 'blocks' | 'dots' | 'seekbar';

export interface MediaTrackImage {
	src?: string;
	url?: string;
	source_url?: string;
	alt?: string;
	alt_text?: string;
}

export interface MediaTrack {
	id?: number;
	url?: string;
	source_url?: string;
	title?: string | { raw?: string; rendered?: string };
	artist?: string;
	album?: string;
	fileLength?: string;
	meta?: {
		artist?: string;
		album?: string;
	};
	media_details?: {
		artist?: string;
		album?: string;
		length_formatted?: string;
	};
	image?: MediaTrackImage;
}

export interface PlaylistAttributes extends Record< string, unknown > {
	type: string;
	order: string;
	showTracklist: boolean;
	showImages: boolean;
	showPlayButtonArtwork: boolean;
	showArtists: boolean;
	showNumbers: boolean;
	showTrackLength: boolean;
	waveformStyle: WaveformStyle;
	waveformColor?: string;
	waveformGradient?: string;
	waveformBackgroundColor?: string;
	waveformBackgroundGradient?: string;
	caption?: string;
}

export type PlaylistEditProps = BlockEditProps< PlaylistAttributes >;
export type PlaylistSaveProps = BlockSaveProps< PlaylistAttributes >;

export interface PlaylistContextValue {
	currentTrackClientId: string | null;
	setCurrentTrackClientId: ( clientId: string | null ) => void;
	removeTrack?: ( trackClientId: string ) => void;
}

export interface PlaylistTrackData extends Partial< PlaylistTrackAttributes > {
	clientId: string;
}

export type TrackImageAttributes = {
	image: string | undefined;
	imageAlt: string | undefined;
};

export type TrackAttributes = {
	id: number | string | undefined;
	src: string | undefined;
	title: string | undefined;
	artist: string;
	album: string;
	length: string | undefined;
	image: string | undefined;
	imageAlt: string | undefined;
};

export interface PlaylistViewTrack {
	url?: string;
	title?: string;
	artist?: string;
	image?: string;
	imageAlt?: string;
}

export interface PlaylistViewContext {
	playlistId: string;
	currentId: string;
	trackId: string;
	isPlaying?: boolean;
	labelPauseTrack: string;
	labelSelectTrack: string;
	showPlayButtonArtwork?: boolean;
	waveformStyle?: WaveformStyle;
	tracks: string[];
}

export interface PlaylistPlayerEntry {
	url: string;
	instance: {
		isPlaying?: boolean;
		artworkEl?: HTMLImageElement | null;
		play: () => Promise< void > | undefined;
		pause: () => void;
		loadTrack: (
			url: string,
			title?: string,
			artist?: string,
			options?: { artwork?: string; artworkAlt?: string }
		) => Promise< void >;
	};
	container: HTMLElement;
	destroy?: () => void;
}

export interface PlaylistViewState {
	playlists: Record<
		string,
		{
			tracks: Record< string, PlaylistViewTrack >;
		}
	>;
	isCurrentTrack: boolean;
	isCurrentTrackPlaying: boolean;
	trackButtonActionLabel: string;
}

export interface PlaylistStore {
	state: PlaylistViewState;
	actions: { changeTrack: () => void };
	callbacks: { initWaveformPlayer: () => void };
}
