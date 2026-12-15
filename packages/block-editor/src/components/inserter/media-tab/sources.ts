import { __ } from '@wordpress/i18n';
import type { MediaCategory, MediaSource, MediaType } from './types';

export const LIBRARY_SOURCE = 'media-library';

/**
 * A source of the Media tab: where media comes from, with the registered
 * category that holds each media type it has.
 */
export type MediaSourceGroup = {
	name: string;
	label: string;
	categories: Partial< Record< MediaType, MediaCategory > >;
};

// The sources that stand for registered categories by another name: the
// categories that together make up the media library, one per media type, and
// the post's attachments. Everything else a category can be — Openverse,
// anything a plugin registers with `registerInserterMediaCategory` — is a
// source of its own, for the one media type it holds, listed in the order it
// was registered and however many there are.
// TODO: `InserterMediaCategory` has no notion of grouping, so this matches by
// name. A `group` property on the registration API would do this properly.
// TODO: Openverse also searches audio. An audio category for it, grouped here
// with `openverse`, would make "Audio" and "Openverse" a combination, and the
// same goes for the audio attached to a post. Both are left as improvements
// for later: until then those sources aren't offered for audio.
const getSourceGroups = () => [
	{
		name: LIBRARY_SOURCE,
		label: __( 'Media library' ),
		categories: [ 'images', 'videos', 'audio', 'files' ],
	},
	{
		name: 'attached-media',
		label: __( 'Attached media' ),
		categories: [ 'attached-images' ],
	},
];

// The media types, in the order they are offered.
const getMediaTypeOptions = (): { value: MediaType; label: string }[] => [
	{ value: 'image', label: __( 'Images' ) },
	{ value: 'video', label: __( 'Videos' ) },
	{ value: 'audio', label: __( 'Audio' ) },
	{ value: 'file', label: __( 'Files' ) },
];

/**
 * Returns the sources the available categories make up. The media library is
 * the default source, so it comes first. The others keep the order their
 * categories were registered in.
 *
 * @param categories The categories that can be browsed.
 * @return The sources.
 */
export function getMediaSources(
	categories: MediaCategory[]
): MediaSourceGroup[] {
	const groups = getSourceGroups();
	const sources: MediaSourceGroup[] = [];
	categories.forEach( ( category ) => {
		const group = groups.find( ( { categories: names } ) =>
			names.includes( category.name )
		);
		const name = group?.name ?? category.name;
		let source = sources.find( ( candidate ) => candidate.name === name );
		if ( ! source ) {
			source = {
				name,
				label: group?.label ?? category.label,
				categories: {},
			};
			sources.push( source );
		}
		source.categories[ category.mediaType ] ??= category;
	} );
	return [
		...sources.filter( ( { name } ) => name === LIBRARY_SOURCE ),
		...sources.filter( ( { name } ) => name !== LIBRARY_SOURCE ),
	];
}

/**
 * Works out what the tab browses from the media type and the source last
 * chosen. The two filters combine: the media type comes first, and the
 * sources offered are the ones that have media of that type.
 *
 * A source without that type is left out, as a pattern source without
 * patterns is in the Patterns tab, so no choice leads to an empty list. A
 * choice that is no longer available falls back to the first one that is.
 *
 * @param sources        The sources, as `getMediaSources` returns them.
 * @param selectedType   The media type last chosen.
 * @param selectedSource The name of the source last chosen.
 * @return The media types and sources to offer, and the source and category
 *         to browse.
 */
export function getMediaSelection(
	sources: MediaSourceGroup[],
	selectedType: MediaType,
	selectedSource: string
): {
	mediaTypes: { value: MediaType; label: string }[];
	sourceOptions: MediaSource[];
	source?: MediaSourceGroup;
	category?: MediaCategory;
} {
	const mediaTypes = getMediaTypeOptions().filter( ( { value } ) =>
		sources.some( ( source ) => !! source.categories[ value ] )
	);
	const mediaType = (
		mediaTypes.find( ( { value } ) => value === selectedType ) ??
		mediaTypes[ 0 ]
	)?.value;
	const hasMediaType = ( source: MediaSourceGroup ) =>
		!! mediaType && !! source.categories[ mediaType ];
	const source =
		sources.find(
			( candidate ) =>
				candidate.name === selectedSource && hasMediaType( candidate )
		) ?? sources.find( hasMediaType );
	return {
		mediaTypes,
		sourceOptions: sources
			.filter( hasMediaType )
			.map( ( { name, label } ) => ( { name, label } ) ),
		source,
		category: mediaType ? source?.categories[ mediaType ] : undefined,
	};
}
