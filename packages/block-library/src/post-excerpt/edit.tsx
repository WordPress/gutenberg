import type { BlockEditProps } from '@wordpress/blocks';
import clsx from 'clsx';
import { useEntityProp, store as coreStore } from '@wordpress/core-data';
import { useEffect, useMemo, useState } from '@wordpress/element';
import {
	InspectorControls,
	RichText,
	Warning,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	ToggleControl,
	RangeControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { __, _x } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import {
	useCanEditEntity,
	useToolsPanelDropdownMenuProps,
} from '../utils/hooks';
import useDeprecatedTextAlign from '../utils/deprecated-text-align-attributes';
import type { PostExcerptAttributes, PostExcerptContext } from './types';

const ELLIPSIS = '…';

/*
 * One more than the highest length the block offers, matching
 * `block_core_post_excerpt_excerpt_length()`. The server generates the excerpt
 * at this length and the block trims it to its own length, the same way the
 * block is rendered on the front end.
 */
const GENERATED_EXCERPT_LENGTH = 101;

interface ExcerptField {
	raw?: string;
	rendered?: string;
	protected?: boolean;
}

/**
 * Requests the excerpt the server generates at `GENERATED_EXCERPT_LENGTH`.
 *
 * `getEntityRecord` is deliberately not used here. It caches a single record by
 * ID and context and ignores the rest of the query, so the response would
 * overwrite the record the editor has loaded. Generated excerpts are therefore
 * kept in state keyed by their request.
 *
 * Only `excerpt.rendered` is read, so the request asks for the least
 * privileged context. In that context the REST API returns an empty excerpt
 * for password protected posts, which callers therefore do not request.
 *
 * @param postType  Post type of the post to request.
 * @param postId    ID of the post to request.
 * @param isEnabled Whether an excerpt has to be generated.
 * @param modified  Changes whenever the stored post changes.
 *
 * @return The generated excerpt, or `undefined` while the request is in flight.
 */
function useGeneratedExcerpt(
	postType: string | undefined,
	postId: number | undefined,
	isEnabled: boolean,
	modified: string | undefined
): string | undefined {
	const baseURL = useSelect(
		( select ) =>
			(
				select( coreStore ).getEntityConfig( 'postType', postType! ) as
					{ baseURL?: string } | undefined
			 )?.baseURL,
		[ postType ]
	);
	const [ generatedExcerpts, setGeneratedExcerpts ] = useState<
		Record< string, string >
	>( {} );

	const key = isEnabled && baseURL ? `${ postId }|${ modified }` : undefined;
	const isRequested = key !== undefined && key in generatedExcerpts;

	/*
	 * Blocks avoid effects, but this request cannot go through a store
	 * resolver: as explained above, the core-data record cache ignores
	 * `excerpt_length`. The request depends only on the post, not on any user
	 * event, so an effect is the place to make it.
	 */
	useEffect( () => {
		if ( key === undefined || isRequested ) {
			return;
		}

		let isStale = false;

		apiFetch< { excerpt?: ExcerptField } >( {
			path: addQueryArgs( `${ baseURL }/${ postId }`, {
				context: 'view',
				_fields: 'excerpt',
				excerpt_length: GENERATED_EXCERPT_LENGTH,
			} ),
		} )
			.then( ( post ) => {
				if ( ! isStale ) {
					setGeneratedExcerpts( ( state ) => ( {
						...state,
						[ key ]: post?.excerpt?.rendered ?? '',
					} ) );
				}
			} )
			.catch( () => {
				// Keep displaying the excerpt already loaded for the post.
			} );

		return () => {
			isStale = true;
		};
	}, [ key, isRequested, baseURL, postId ] );

	return key === undefined ? undefined : generatedExcerpts[ key ];
}

export default function PostExcerptEditor(
	props: BlockEditProps< PostExcerptAttributes > & {
		context: PostExcerptContext;
	}
) {
	const {
		attributes: {
			moreText,
			showMoreOnNewLine,
			excerptLength = 55,
			showOnlyCustomExcerpt = false,
		},
		setAttributes,
		isSelected,
		context: { postId, postType, queryId },
	} = props;
	useDeprecatedTextAlign( props );

	const isDescendentOfQueryLoop = Number.isFinite( queryId );
	const userCanEdit = useCanEditEntity( 'postType', postType!, postId! );

	const [ rawExcerpt, setExcerpt, fullExcerpt ] = useEntityProp<
		string,
		ExcerptField | undefined
	>( 'postType', postType!, 'excerpt', postId );
	const record = useSelect(
		( select ) =>
			select( coreStore ).getEntityRecord(
				'postType',
				postType!,
				postId!
			) as { excerpt?: ExcerptField; modified_gmt?: string } | undefined,
		[ postType, postId ]
	);

	/*
	 * While a revision or a browser backup is displayed, `useEntityProp` reads
	 * the excerpt from it instead of from the stored post.
	 */
	const isShowingRevision = !! fullExcerpt && fullExcerpt !== record?.excerpt;

	/*
	 * `excerpt_length` only changes the response for posts without a stored
	 * excerpt: `wp_trim_excerpt()` returns a stored excerpt untouched and
	 * applies the filter only while generating one from the post content.
	 * Posts that have an excerpt therefore reuse the record the editor has
	 * already loaded instead of spending a request on a response that cannot
	 * differ. An excerpt that has been edited but not yet stored is displayed
	 * as typed, so it does not need a generated excerpt either.
	 * Password protected posts keep the excerpt loaded in the edit context,
	 * since a request in the view context returns it empty.
	 */
	const needsGeneratedExcerpt =
		! isShowingRevision &&
		!! record &&
		! fullExcerpt?.protected &&
		! fullExcerpt?.raw?.trim() &&
		! rawExcerpt?.trim();

	const generatedExcerpt = useGeneratedExcerpt(
		postType,
		postId,
		needsGeneratedExcerpt,
		record?.modified_gmt
	);

	/*
	 * While the request is in flight the excerpt already loaded for the post
	 * is displayed, so that the block is never blank.
	 */
	const renderedExcerpt = needsGeneratedExcerpt
		? ( generatedExcerpt ?? fullExcerpt?.rendered )
		: fullExcerpt?.rendered;
	const isProtected = fullExcerpt?.protected;

	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	/**
	 * Check if the post type supports excerpts.
	 * Add an exception and return early for the "page" post type,
	 * which is registered without support for the excerpt UI,
	 * but supports saving the excerpt to the database.
	 * See: https://core.trac.wordpress.org/browser/branches/6.1/src/wp-includes/post.php#L65
	 * Without this exception, users that have excerpts saved to the database will
	 * not be able to edit the excerpts.
	 */
	const postTypeSupportsExcerpts = useSelect(
		( select ) => {
			if ( postType === 'page' ) {
				return true;
			}
			return !! select( coreStore ).getPostType( postType! )?.supports
				?.excerpt;
		},
		[ postType ]
	);

	/**
	 * The excerpt is editable if:
	 * - The user can edit the post
	 * - It is not a descendent of a Query Loop block
	 * - The post type supports excerpts
	 */
	const isEditable =
		userCanEdit && ! isDescendentOfQueryLoop && postTypeSupportsExcerpts;

	const blockProps = useBlockProps();

	/**
	 * translators: If your word count is based on single characters (e.g. East Asian characters),
	 * enter 'characters_excluding_spaces' or 'characters_including_spaces'. Otherwise, enter 'words'.
	 * Do not translate into your own language.
	 */
	const wordCountType: string = _x(
		'words',
		'Word count type. Do not translate!'
	);

	/**
	 * When excerpt is editable, strip the html tags from
	 * rendered excerpt. This will be used if the entity's
	 * excerpt has been produced from the content.
	 */
	const strippedRenderedExcerpt = useMemo( () => {
		if ( ! renderedExcerpt ) {
			return '';
		}
		const document = new window.DOMParser().parseFromString(
			renderedExcerpt,
			'text/html'
		);
		return document.body.textContent || document.body.innerText || '';
	}, [ renderedExcerpt ] );

	const inspectorControls = (
		<InspectorControls>
			<ToolsPanel
				label={ __( 'Settings' ) }
				resetAll={ () => {
					setAttributes( {
						showMoreOnNewLine: true,
						excerptLength: 55,
						showOnlyCustomExcerpt: false,
					} );
				} }
				dropdownMenuProps={ dropdownMenuProps }
			>
				<ToolsPanelItem
					hasValue={ () => showMoreOnNewLine !== true }
					label={ __( 'Show link on new line' ) }
					onDeselect={ () =>
						setAttributes( { showMoreOnNewLine: true } )
					}
					isShownByDefault
				>
					<ToggleControl
						label={ __( 'Show link on new line' ) }
						checked={ showMoreOnNewLine }
						onChange={ ( newShowMoreOnNewLine ) =>
							setAttributes( {
								showMoreOnNewLine: newShowMoreOnNewLine,
							} )
						}
					/>
				</ToolsPanelItem>
				<ToolsPanelItem
					hasValue={ () => showOnlyCustomExcerpt !== false }
					label={ __( 'Show only custom excerpts' ) }
					onDeselect={ () =>
						setAttributes( { showOnlyCustomExcerpt: false } )
					}
					isShownByDefault
				>
					<ToggleControl
						label={ __( 'Show only custom excerpts' ) }
						help={ __(
							'Hide the block on posts without a custom excerpt.'
						) }
						checked={ showOnlyCustomExcerpt }
						onChange={ ( newValue ) =>
							setAttributes( {
								showOnlyCustomExcerpt: newValue,
							} )
						}
					/>
				</ToolsPanelItem>
				<ToolsPanelItem
					hasValue={ () => excerptLength !== 55 }
					label={ __( 'Max number of words' ) }
					onDeselect={ () => setAttributes( { excerptLength: 55 } ) }
					isShownByDefault
				>
					<RangeControl
						label={ __( 'Max number of words' ) }
						value={ excerptLength }
						onChange={ ( value ) => {
							setAttributes( { excerptLength: value } );
						} }
						min={ 10 }
						max={ 100 }
					/>
				</ToolsPanelItem>
			</ToolsPanel>
		</InspectorControls>
	);

	if ( ! postType || ! postId ) {
		return (
			<>
				{ inspectorControls }
				<div { ...blockProps }>
					<p>{ __( 'This block will display the excerpt.' ) }</p>
				</div>
			</>
		);
	}
	if ( isProtected && ! userCanEdit ) {
		return (
			<div { ...blockProps }>
				<Warning>
					{ __(
						'The content is currently protected and does not have the available excerpt.'
					) }
				</Warning>
			</div>
		);
	}
	const readMoreLink = (
		<RichText
			identifier="moreText"
			className="wp-block-post-excerpt__more-link"
			tagName="a"
			aria-label={ __( '“Read more” link text' ) }
			placeholder={ __( 'Add "read more" link text' ) }
			value={ moreText }
			onChange={ ( newMoreText ) =>
				setAttributes( { moreText: newMoreText } )
			}
			withoutInteractiveFormatting
		/>
	);
	const excerptClassName = clsx( 'wp-block-post-excerpt__excerpt', {
		'is-inline': ! showMoreOnNewLine,
	} );

	/**
	 * The excerpt length setting needs to be applied to both
	 * the raw and the rendered excerpt depending on which is being used.
	 */
	const isHiddenOnSite = showOnlyCustomExcerpt && ! rawExcerpt?.trim();
	const rawOrRenderedExcerpt = isHiddenOnSite
		? ''
		: ( rawExcerpt || strippedRenderedExcerpt ).trim();
	const emptyExcerptText = isHiddenOnSite
		? __( 'No custom excerpt. This block is hidden on the site.' )
		: __( 'No excerpt found' );

	let trimmedExcerpt = '';
	if ( wordCountType === 'words' ) {
		trimmedExcerpt = rawOrRenderedExcerpt
			.split( /\s+/, excerptLength )
			.join( ' ' );
	} else if ( wordCountType === 'characters_excluding_spaces' ) {
		/*
		 * 1. Split the excerpt at the character limit,
		 * then join the substrings back into one string.
		 * 2. Count the number of spaces in the excerpt
		 * by comparing the lengths of the string with and without spaces.
		 * 3. Add the number to the length of the visible excerpt,
		 * so that the spaces are excluded from the word count.
		 */
		const excerptWithSpaces = rawOrRenderedExcerpt
			.split( '', excerptLength )
			.join( '' );

		const numberOfSpaces =
			excerptWithSpaces.length -
			excerptWithSpaces.replaceAll( ' ', '' ).length;

		trimmedExcerpt = rawOrRenderedExcerpt
			.split( '', excerptLength + numberOfSpaces )
			.join( '' );
	} else if ( wordCountType === 'characters_including_spaces' ) {
		trimmedExcerpt = rawOrRenderedExcerpt
			.split( '', excerptLength )
			.join( '' );
	}

	const isTrimmed = trimmedExcerpt !== rawOrRenderedExcerpt;

	const excerptContent = isEditable ? (
		<RichText
			className={ excerptClassName }
			aria-label={ __( 'Excerpt text' ) }
			value={
				isSelected
					? rawOrRenderedExcerpt
					: ( ! isTrimmed
							? rawOrRenderedExcerpt
							: trimmedExcerpt + ELLIPSIS ) || emptyExcerptText
			}
			onChange={ setExcerpt }
			tagName="p"
			allowedFormats={ [] }
			preserveWhiteSpace
		/>
	) : (
		<p className={ excerptClassName }>
			{ ! isTrimmed
				? rawOrRenderedExcerpt || emptyExcerptText
				: trimmedExcerpt + ELLIPSIS }
		</p>
	);
	return (
		<>
			{ inspectorControls }
			<div { ...blockProps }>
				{ excerptContent }
				{ ! showMoreOnNewLine && ' ' }
				{ showMoreOnNewLine ? (
					<p className="wp-block-post-excerpt__more-text">
						{ readMoreLink }
					</p>
				) : (
					readMoreLink
				) }
			</div>
		</>
	);
}
