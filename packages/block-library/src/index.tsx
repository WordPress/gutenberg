import {
	setDefaultBlockName,
	setFreeformContentHandlerName,
	setUnregisteredTypeHandlerName,
	setGroupingBlockName,
	registerBlockType,
	parse,
	store as blocksStore,
} from '@wordpress/blocks';
import { useDisabled } from '@wordpress/compose';
import { select } from '@wordpress/data';
import {
	RecursionProvider,
	useBlockProps,
	useHasRecursion,
	useInnerBlocksProps,
	Warning,
} from '@wordpress/block-editor';
import { useMemo } from '@wordpress/element';
import { useServerSideRender } from '@wordpress/server-side-render';
import { __, sprintf } from '@wordpress/i18n';
import HtmlRenderer from './utils/html-renderer';
import { useCanEditPostContext } from './utils/hooks';
// Experimental blocks are only registered in the Gutenberg plugin (see
// `__experimentalRegisterExperimentalCoreBlocks`). `registerCoreBlocks`
// filters them out via `isBlockMetadataExperimental`, so they are never
// available in WordPress core regardless of what ends up in the bundle.
import * as accordion from './accordion';
import * as accordionItem from './accordion-item';
import * as accordionHeading from './accordion-heading';
import * as accordionPanel from './accordion-panel';
import * as archives from './archives';
import * as avatar from './avatar';
import * as audio from './audio';
import * as breadcrumbs from './breadcrumbs';
import * as button from './button';
import * as buttons from './buttons';
import * as calendar from './calendar';
import * as categories from './categories';
import * as classic from './freeform';
import * as code from './code';
import * as column from './column';
import * as columns from './columns';
import * as comments from './comments';
import * as commentAuthorAvatar from './comment-author-avatar';
import * as commentAuthorName from './comment-author-name';
import * as commentContent from './comment-content';
import * as commentDate from './comment-date';
import * as commentEditLink from './comment-edit-link';
import * as commentReplyLink from './comment-reply-link';
import * as commentTemplate from './comment-template';
import * as commentsPaginationPrevious from './comments-pagination-previous';
import * as commentsPagination from './comments-pagination';
import * as commentsPaginationNext from './comments-pagination-next';
import * as commentsPaginationNumbers from './comments-pagination-numbers';
import * as commentsTitle from './comments-title';
import * as cover from './cover';
import * as descriptionList from './description-list';
import * as descriptionTerm from './description-term';
import * as descriptionDetail from './description-detail';
import * as details from './details';
import * as embed from './embed';
import * as file from './file';
import * as gallery from './gallery';
import * as group from './group';
import * as heading from './heading';
import * as homeLink from './home-link';
import * as html from './html';
import * as icon from './icon';
import * as image from './image';
import * as latestComments from './latest-comments';
import * as latestPosts from './latest-posts';
import * as list from './list';
import * as math from './math';
import * as listItem from './list-item';
import * as logInOut from './loginout';
import * as mediaText from './media-text';
import * as missing from './missing';
import * as more from './more';
import * as navigation from './navigation';
import * as navigationLink from './navigation-link';
import * as navigationSubmenu from './navigation-submenu';
import * as nextpage from './nextpage';
import * as navigationOverlayClose from './navigation-overlay-close';
import * as pattern from './pattern';
import * as pageList from './page-list';
import * as pageListItem from './page-list-item';
import * as paragraph from './paragraph';
import * as playlist from './playlist';
import * as playlistTrack from './playlist-track';
import * as postAuthor from './post-author';
import * as postAuthorName from './post-author-name';
import * as postAuthorBiography from './post-author-biography';
import * as postComment from './post-comment';
import * as postCommentsCount from './post-comments-count';
import * as postCommentsForm from './post-comments-form';
import * as postCommentsLink from './post-comments-link';
import * as postContent from './post-content';
import * as postDate from './post-date';
import * as postExcerpt from './post-excerpt';
import * as postFeaturedImage from './post-featured-image';
import * as postNavigationLink from './post-navigation-link';
import * as postTemplate from './post-template';
import * as postTerms from './post-terms';
import * as postTimeToRead from './post-time-to-read';
import * as postTitle from './post-title';
import * as preformatted from './preformatted';
import * as pullquote from './pullquote';
import * as query from './query';
import * as queryNoResults from './query-no-results';
import * as queryPagination from './query-pagination';
import * as queryPaginationNext from './query-pagination-next';
import * as queryPaginationNumbers from './query-pagination-numbers';
import * as queryPaginationPrevious from './query-pagination-previous';
import * as queryTitle from './query-title';
import * as queryTotal from './query-total';
import * as quote from './quote';
import * as reusableBlock from './block';
import * as readMore from './read-more';
import * as rss from './rss';
import * as search from './search';
import * as separator from './separator';
import * as shortcode from './shortcode';
import * as siteLogo from './site-logo';
import * as siteTagline from './site-tagline';
import * as siteTitle from './site-title';
import * as socialLink from './social-link';
import * as socialLinks from './social-links';
import * as spacer from './spacer';
import * as tabPanel from './tab-panel';
import * as tabPanels from './tab-panels';
import * as table from './table';
import * as tableOfContents from './table-of-contents';
import * as tabList from './tab-list';
import * as tabs from './tabs';
import * as tagCloud from './tag-cloud';
import * as templatePart from './template-part';
import * as termCount from './term-count';
import * as termDescription from './term-description';
import * as termName from './term-name';
import * as termsQuery from './terms-query';
import * as termTemplate from './term-template';
import * as textColumns from './text-columns';
import * as verse from './verse';
import * as video from './video';
import * as footnotes from './footnotes';
import isBlockMetadataExperimental from './utils/is-block-metadata-experimental';
import { unlock } from './lock-unlock';
import type { CoreBlockModule } from './types';

/**
 * Function to get all the block-library blocks in an array
 */
const getAllBlocks = () => {
	const blocks: CoreBlockModule[] = [
		// Common blocks are grouped at the top to prioritize their display
		// in various contexts — like the inserter and auto-complete components.
		paragraph,
		image,
		heading,
		gallery,
		list,
		listItem,
		quote,

		// Register all remaining core blocks.
		accordion,
		accordionItem,
		accordionHeading,
		accordionPanel,
		archives,
		audio,
		button,
		buttons,
		calendar,
		categories,
		code,
		column,
		columns,
		commentAuthorAvatar,
		cover,
		descriptionList,
		descriptionTerm,
		descriptionDetail,
		details,
		embed,
		file,
		group,
		html,
		math,
		latestComments,
		latestPosts,
		mediaText,
		missing,
		more,
		nextpage,
		pageList,
		pageListItem,
		pattern,
		playlist,
		playlistTrack,
		preformatted,
		pullquote,
		reusableBlock,
		rss,
		search,
		separator,
		shortcode,
		socialLink,
		socialLinks,
		spacer,
		table,
		tabs,
		tabList,
		tabPanels,
		tabPanel,
		tagCloud,
		textColumns,
		verse,
		video,
		footnotes,

		// theme blocks
		navigation,
		navigationLink,
		navigationSubmenu,
		siteLogo,
		siteTitle,
		siteTagline,
		query,
		templatePart,
		avatar,
		postTitle,
		postExcerpt,
		postFeaturedImage,
		postContent,
		postAuthor,
		postAuthorName,
		postComment,
		postCommentsCount,
		postCommentsLink,
		postDate,
		postTerms,
		postNavigationLink,
		postTemplate,
		postTimeToRead,
		queryPagination,
		queryPaginationNext,
		queryPaginationNumbers,
		queryPaginationPrevious,
		queryNoResults,
		queryTotal,
		readMore,
		comments,
		commentAuthorName,
		commentContent,
		commentDate,
		commentEditLink,
		commentReplyLink,
		commentTemplate,
		commentsTitle,
		commentsPagination,
		commentsPaginationNext,
		commentsPaginationNumbers,
		commentsPaginationPrevious,
		postCommentsForm,
		tableOfContents,
		homeLink,
		icon,
		logInOut,
		navigationOverlayClose,
		termCount,
		termDescription,
		termName,
		termsQuery,
		termTemplate,
		queryTitle,
		postAuthorBiography,
		breadcrumbs,
	];

	blocks.push( classic );

	return blocks.filter( Boolean );
};

/**
 * Function to get all the core blocks in an array.
 *
 * @example
 * ```js
 * import { __experimentalGetCoreBlocks } from '@wordpress/block-library';
 *
 * const coreBlocks = __experimentalGetCoreBlocks();
 * ```
 */
export const __experimentalGetCoreBlocks = () =>
	getAllBlocks().filter(
		( { metadata } ) => ! isBlockMetadataExperimental( metadata )
	);

const NOOP = () => {};

/**
 * Builds block components for pattern-backed PHP-only blocks.
 *
 * @param blockName Registered block name.
 * @param markup    Pattern markup.
 * @return Block components.
 */
function createPatternBlockComponents( blockName: string, markup: string ) {
	function save() {
		// The markup stays in the registration, so an instance only saves attributes.
		return null;
	}

	// The binding source writes bound edits to `content`, so this controlled
	// tree needs no sync handlers.
	function PatternBlockEdit() {
		const blocks = useMemo( () => parse( markup ), [] );
		const innerBlocksProps = useInnerBlocksProps( useBlockProps(), {
			value: blocks,
			onInput: NOOP,
			onChange: NOOP,
			// The structure belongs to the registration, so nothing can be added,
			// removed or moved. Edits that changed it would be lost on save.
			templateLock: 'all',
			renderAppender: false,
		} );
		return <div { ...innerBlocksProps } />;
	}

	function RecursionWarning() {
		const blockProps = useBlockProps();
		return (
			<div { ...blockProps }>
				<Warning>
					{ __( 'Block cannot be rendered inside itself.' ) }
				</Warning>
			</div>
		);
	}

	function Edit() {
		const hasAlreadyRendered = useHasRecursion( blockName );

		if ( hasAlreadyRendered ) {
			return <RecursionWarning />;
		}

		return (
			<RecursionProvider uniqueId={ blockName }>
				<PatternBlockEdit />
			</RecursionProvider>
		);
	}

	return { edit: Edit, save };
}

/**
 * Function to register core blocks provided by the block editor.
 *
 * @param blocks An optional array of the core blocks being registered.
 *
 * @example
 * ```js
 * import { registerCoreBlocks } from '@wordpress/block-library';
 *
 * registerCoreBlocks();
 * ```
 */
export const registerCoreBlocks = (
	blocks = __experimentalGetCoreBlocks()
) => {
	blocks.forEach( ( { init } ) => init() );

	// Auto-register PHP-only blocks with ServerSideRender
	if ( window.__unstableAutoRegisterBlocks ) {
		window.__unstableAutoRegisterBlocks.forEach( ( blockName ) => {
			// Pattern-backed blocks use the dedicated registration below.
			if ( window.__unstableAutoRegisterBlockPatterns?.[ blockName ] ) {
				return;
			}

			const bootstrappedBlockType = unlock(
				select( blocksStore )
			).getBootstrappedBlockType( blockName );

			registerBlockType( blockName, {
				// Use all metadata from PHP registration,
				// but fall back title to block name if not provided,
				// ensure minimum apiVersion 3 for block wrapper support,
				// and override with a ServerSideRender-based edit function.
				...bootstrappedBlockType,
				title: bootstrappedBlockType?.title || blockName,
				...( ( bootstrappedBlockType?.apiVersion ?? 0 ) < 3 && {
					apiVersion: 3,
				} ),
				// Always pass the postId context so the server-side render can
				// reproduce the same output as the front end, while preserving
				// any context declared in the block's PHP registration.
				usesContext: Array.from(
					new Set( [
						...( bootstrappedBlockType?.usesContext ?? [] ),
						'postId',
						'postType',
					] )
				),
				// Inspector controls are rendered by the auto-register hook in block-editor
				edit: function Edit( { attributes, context } ) {
					const disabledRef = useDisabled();
					const blockProps = useBlockProps( { ref: disabledRef } );
					const canEditPost = useCanEditPostContext(
						context?.postType as string | undefined,
						context?.postId as string | number | undefined
					);
					const { content, status, error } = useServerSideRender( {
						block: blockName,
						attributes,
						urlQueryArgs: {
							// The block-renderer endpoint requires `edit_post`
							// permissions for the post referenced by
							// `post_id`, and the `postId` block context can
							// reference a post the current user can't edit
							// (e.g. another author's post in a query-like
							// block), which failed with a 403 error. Withhold
							// `post_id` only when the post is confirmed
							// non-editable; when that can't be determined
							// (e.g. `postId` and `postType` coming from
							// different providers don't designate a readable
							// post), forward it and let the server decide,
							// as before.
							post_id:
								canEditPost === false
									? undefined
									: context?.postId,
						},
					} );

					if ( status === 'loading' ) {
						return (
							<div { ...blockProps }>{ __( 'Loading…' ) }</div>
						);
					}

					if ( status === 'error' ) {
						return (
							<div { ...blockProps }>
								{ sprintf(
									/* translators: %s: error message describing the problem */
									__( 'Error loading block: %s' ),
									error as string
								) }
							</div>
						);
					}

					return (
						<HtmlRenderer
							wrapperProps={ blockProps }
							html={ content }
						/>
					);
				},
				save: () => null,
			} );
		} );
	}

	// Auto-register PHP-only `pattern` blocks.
	if ( window.__unstableAutoRegisterBlockPatterns ) {
		Object.entries( window.__unstableAutoRegisterBlockPatterns ).forEach(
			( [ blockName, markup ] ) => {
				const bootstrappedBlockType = unlock(
					select( blocksStore )
				).getBootstrappedBlockType( blockName );

				registerBlockType( blockName, {
					...bootstrappedBlockType,
					title: bootstrappedBlockType?.title || blockName,
					...( ( bootstrappedBlockType?.apiVersion ?? 0 ) < 3 && {
						apiVersion: 3,
					} ),
					// The edit component renders the pattern, so the preview only needs
					// an example to exist.
					example: bootstrappedBlockType?.example ?? {},
					// Each instance needs an overrides object of its own. Define the
					// default here because an empty PHP array reaches JavaScript as `[]`.
					attributes: {
						...bootstrappedBlockType?.attributes,
						content: { type: 'object', default: {} },
					},
					...createPatternBlockComponents( blockName, markup ),
				} );
			}
		);
	}

	setDefaultBlockName( paragraph.name );
	if (
		window.wp &&
		window.wp.oldEditor &&
		blocks.some( ( { name } ) => name === classic.name )
	) {
		setFreeformContentHandlerName( classic.name );
	}
	setUnregisteredTypeHandlerName( missing.name );
	setGroupingBlockName( group.name );
};

/**
 * Function to register the core blocks that are only available in the
 * Gutenberg plugin, based on the `__experimental` field of their `block.json`
 * file:
 *
 * - `"pluginOnly"`: Always registered.
 * - `true`: Only registered when the "Experimental blocks" setting is enabled
 *   on the Gutenberg > Experiments page.
 *
 * This function is only defined in the Gutenberg plugin.
 *
 * @example
 * ```js
 * import { __experimentalRegisterExperimentalCoreBlocks } from '@wordpress/block-library';
 *
 * __experimentalRegisterExperimentalCoreBlocks();
 * ```
 */
export const __experimentalRegisterExperimentalCoreBlocks =
	globalThis.IS_GUTENBERG_PLUGIN
		? () => {
				getAllBlocks()
					.filter( ( { metadata } ) =>
						isBlockMetadataExperimental( metadata )
					)
					.filter(
						( { metadata: { __experimental } } ) =>
							__experimental === 'pluginOnly' ||
							window?.__experimentalEnableBlockExperiments
					)
					.forEach( ( { init } ) => init() );
			}
		: undefined;

export { privateApis } from './private-apis';
