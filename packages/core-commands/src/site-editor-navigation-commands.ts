import { useCommandLoader } from '@wordpress/commands';
import { __ } from '@wordpress/i18n';
import { useMemo, useEffect, useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { post, page, layout, symbolFilled, backup } from '@wordpress/icons';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { addQueryArgs, getPath, getQueryArg } from '@wordpress/url';
import { useDebounce } from '@wordpress/compose';
import { decodeEntities } from '@wordpress/html-entities';
import type { CommandConfig, CommandLoaderHook } from '@wordpress/commands';
import type {
	Post,
	Page,
	WpTemplate,
	WpTemplatePart,
} from '@wordpress/core-data';
import type { RouterPrivateApis } from '@wordpress/router';
import { unlock } from './lock-unlock';
import { orderEntityRecordsBySearch } from './utils/order-entity-records-by-search';
import type {
	NavigationPostType,
	NavigationTemplateType,
} from './private-types';

const { useHistory } = unlock< RouterPrivateApis >( routerPrivateApis );

const icons = {
	post,
	page,
	wp_template: layout,
	wp_template_part: symbolFilled,
};

function useDebouncedValue( value: string ) {
	const [ debouncedValue, setDebouncedValue ] = useState( '' );
	const debounced = useDebounce( setDebouncedValue, 250 );

	useEffect( () => {
		debounced( value );
		return () => debounced.cancel();
	}, [ debounced, value ] );

	return debouncedValue;
}

// Route mapping for experimental site editor
const ROUTE_MAPPING = {
	'/template': '/templates',
	'/pattern': '/patterns',
};

// Helper to determine the site editor page URL
function getSiteEditorPage() {
	return window.__experimentalExtensibleSiteEditor
		? 'admin.php?page=site-editor-v2'
		: 'site-editor.php';
}

// Helper to map routes for experimental site editor
function mapRoute( path: string ) {
	if ( ! window.__experimentalExtensibleSiteEditor ) {
		return path;
	}

	// Check if path needs mapping
	for ( const [ oldPath, newPath ] of Object.entries( ROUTE_MAPPING ) ) {
		if ( path === oldPath || path.startsWith( oldPath + '?' ) ) {
			// Handle template parts special case
			if ( path.includes( 'postType=wp_template_part' ) ) {
				return '/template-parts';
			}
			// Replace the base path
			return path.replace( oldPath, newPath );
		}
	}

	return path;
}

// Helper to check if currently in site editor
function isInSiteEditor() {
	const path = getPath( window.location.href );
	return (
		path?.includes( 'site-editor.php' ) ||
		path?.includes( 'page=site-editor-v2' )
	);
}

// The classic site editor still loads when the extensible site editor
// experiment is on, so check the page before the experiment.
function isInClassicSiteEditor() {
	return !! getPath( window.location.href )?.includes( 'site-editor.php' );
}

// Opens a screen of the site editor's Styles panel, such as `/css`.
function goToStylesSection(
	history: ReturnType< typeof useHistory >,
	section: string
) {
	if ( isInClassicSiteEditor() ) {
		// The Styles panel reads `preview` only when it mounts, so dropping it
		// would close the Style Book but leave its button pressed.
		const preview =
			getQueryArg( window.location.href, 'preview' ) === 'stylebook'
				? 'stylebook'
				: undefined;
		history.navigate( addQueryArgs( '/styles', { section, preview } ) );
	} else if ( window.__experimentalExtensibleSiteEditor ) {
		// This site editor's router only reads `p`, so `section` goes inside it.
		document.location = addQueryArgs( getSiteEditorPage(), {
			p: `/styles?section=${ section }`,
		} );
	} else {
		document.location = addQueryArgs( getSiteEditorPage(), {
			p: '/styles',
			section,
		} );
	}
}

const getNavigationCommandLoaderPerPostType = (
	postType: NavigationPostType
): CommandLoaderHook =>
	function useNavigationCommandLoader( { search } ) {
		const history = useHistory();
		const { isBlockBasedTheme, canCreateTemplate } = useSelect(
			( select ) => {
				return {
					isBlockBasedTheme:
						select( coreStore ).getCurrentTheme()?.is_block_theme,
					canCreateTemplate: select( coreStore ).canUser( 'create', {
						kind: 'postType',
						name: 'wp_template',
					} ),
				};
			},
			[]
		);
		const delayedSearch = useDebouncedValue( search );
		const { records, isLoading } = useSelect(
			( select ) => {
				if ( ! delayedSearch ) {
					return {
						isLoading: false,
					};
				}

				const query = {
					search: delayedSearch,
					per_page: 10,
					orderby: 'relevance',
					status: [
						'publish',
						'future',
						'draft',
						'pending',
						'private',
					],
				};
				return {
					records: select( coreStore ).getEntityRecords<
						Post | Page
					>( 'postType', postType, query ),
					isLoading: ! select( coreStore ).hasFinishedResolution(
						'getEntityRecords',
						[ 'postType', postType, query ]
					),
				};
			},
			[ delayedSearch ]
		);

		const commands = useMemo< CommandConfig[] >( () => {
			return ( records ?? [] ).map< CommandConfig >( ( record ) => {
				const command: Omit< CommandConfig, 'callback' > = {
					name: postType + '-' + record.id,
					searchLabel: record.title?.rendered + ' ' + record.id,
					label: record.title?.rendered
						? decodeEntities( record.title?.rendered )
						: __( '(no title)' ),
					icon: icons[ postType ],
					category: 'edit',
				};

				if (
					! canCreateTemplate ||
					postType === 'post' ||
					( postType === 'page' && ! isBlockBasedTheme )
				) {
					return {
						...command,
						callback: ( { close } ) => {
							const args = {
								post: record.id,
								action: 'edit',
							};
							const targetUrl = addQueryArgs( 'post.php', args );
							document.location = targetUrl;
							close();
						},
					};
				}

				const isSiteEditor = isInSiteEditor();

				return {
					...command,
					callback: ( { close } ) => {
						if ( isSiteEditor ) {
							history.navigate(
								`/${ postType }/${ record.id }?canvas=edit`
							);
						} else {
							document.location = addQueryArgs(
								getSiteEditorPage(),
								{
									p: `/${ postType }/${ record.id }`,
									canvas: 'edit',
								}
							);
						}
						close();
					},
				};
			} );
		}, [ canCreateTemplate, records, isBlockBasedTheme, history ] );

		return {
			commands,
			isLoading,
		};
	};

const getNavigationCommandLoaderPerTemplate = (
	templateType: NavigationTemplateType
): CommandLoaderHook =>
	function useNavigationCommandLoader( { search } ) {
		const history = useHistory();
		const { isBlockBasedTheme, canCreateTemplate } = useSelect(
			( select ) => {
				return {
					isBlockBasedTheme:
						select( coreStore ).getCurrentTheme()?.is_block_theme,
					canCreateTemplate: select( coreStore ).canUser( 'create', {
						kind: 'postType',
						name: templateType,
					} ),
				};
			},
			[]
		);
		const { records, isLoading } = useSelect( ( select ) => {
			const { getEntityRecords } = select( coreStore );
			const query = { per_page: -1 };
			return {
				records: getEntityRecords< WpTemplate | WpTemplatePart >(
					'postType',
					templateType,
					query
				),
				isLoading: ! select( coreStore ).hasFinishedResolution(
					'getEntityRecords',
					[ 'postType', templateType, query ]
				),
			};
		}, [] );

		/*
		 * wp_template and wp_template_part endpoints do not support per_page or orderby parameters.
		 * We need to sort the results based on the search query to avoid removing relevant
		 * records below using .slice().
		 */
		const orderedRecords = useMemo( () => {
			return orderEntityRecordsBySearch( records, search ).slice( 0, 10 );
		}, [ records, search ] );

		const commands = useMemo< CommandConfig[] >( () => {
			if (
				! canCreateTemplate ||
				( ! isBlockBasedTheme && templateType !== 'wp_template_part' )
			) {
				return [];
			}
			const isSiteEditor = getPath( window.location.href )?.includes(
				'site-editor.php'
			);
			const result: CommandConfig[] = [];
			result.push(
				...orderedRecords.map< CommandConfig >( ( record ) => {
					return {
						name: templateType + '-' + record.id,
						searchLabel: record.title?.rendered + ' ' + record.id,
						label: record.title?.rendered
							? record.title?.rendered
							: __( '(no title)' ),
						icon: icons[ templateType ],
						category: 'edit',
						callback: ( { close } ) => {
							if ( isSiteEditor ) {
								history.navigate(
									`/${ templateType }/${ record.id }?canvas=edit`
								);
							} else {
								document.location = addQueryArgs(
									getSiteEditorPage(),
									{
										p: `/${ templateType }/${ record.id }`,
										canvas: 'edit',
									}
								);
							}
							close();
						},
					};
				} )
			);

			if (
				orderedRecords?.length > 0 &&
				templateType === 'wp_template_part'
			) {
				result.push( {
					name: 'core/edit-site/open-template-parts',
					label: __( 'Go to: Template parts' ),
					category: 'view',
					callback: ( { close } ) => {
						if ( isSiteEditor ) {
							history.navigate(
								mapRoute(
									'/pattern?postType=wp_template_part&categoryId=all-parts'
								)
							);
						} else {
							document.location = addQueryArgs(
								getSiteEditorPage(),
								{
									p: mapRoute( '/pattern' ),
									postType: 'wp_template_part',
									categoryId: 'all-parts',
								}
							);
						}
						close();
					},
				} );
			}
			return result;
		}, [ canCreateTemplate, isBlockBasedTheme, orderedRecords, history ] );

		return {
			commands,
			isLoading,
		};
	};

const getSiteEditorBasicNavigationCommands = () =>
	function useSiteEditorBasicNavigationCommands() {
		const history = useHistory();
		const isSiteEditor = isInSiteEditor();
		const { isBlockBasedTheme, canCreateTemplate, canCreatePatterns } =
			useSelect( ( select ) => {
				return {
					isBlockBasedTheme:
						select( coreStore ).getCurrentTheme()?.is_block_theme,
					canCreateTemplate: select( coreStore ).canUser( 'create', {
						kind: 'postType',
						name: 'wp_template',
					} ),
					canCreatePatterns: select( coreStore ).canUser( 'create', {
						kind: 'postType',
						name: 'wp_block',
					} ),
				};
			}, [] );
		const commands = useMemo< CommandConfig[] >( () => {
			const result: CommandConfig[] = [];

			if ( canCreateTemplate && isBlockBasedTheme ) {
				// Go to Styles command
				result.push( {
					name: 'core/edit-site/open-styles',
					label: __( 'Go to: Styles' ),
					category: 'view',
					callback: ( { close } ) => {
						if ( isSiteEditor ) {
							history.navigate( '/styles' );
						} else {
							document.location = addQueryArgs(
								getSiteEditorPage(),
								{
									p: '/styles',
								}
							);
						}
						close();
					},
				} );

				result.push( {
					name: 'core/edit-site/open-navigation',
					label: __( 'Go to: Navigation' ),
					category: 'view',
					callback: ( { close } ) => {
						if ( isSiteEditor ) {
							history.navigate( '/navigation' );
						} else {
							document.location = addQueryArgs(
								getSiteEditorPage(),
								{
									p: '/navigation',
								}
							);
						}
						close();
					},
				} );

				result.push( {
					name: 'core/edit-site/open-templates',
					label: __( 'Go to: Templates' ),
					category: 'view',
					callback: ( { close } ) => {
						if ( isSiteEditor ) {
							history.navigate( mapRoute( '/template' ) );
						} else {
							document.location = addQueryArgs(
								getSiteEditorPage(),
								{
									p: mapRoute( '/template' ),
								}
							);
						}
						close();
					},
				} );
			}

			if ( canCreatePatterns ) {
				result.push( {
					name: 'core/edit-site/open-patterns',
					label: __( 'Go to: Patterns' ),
					category: 'view',
					callback: ( { close } ) => {
						if ( canCreateTemplate ) {
							if ( isSiteEditor ) {
								history.navigate( mapRoute( '/pattern' ) );
							} else {
								document.location = addQueryArgs(
									getSiteEditorPage(),
									{
										p: mapRoute( '/pattern' ),
									}
								);
							}
							close();
						} else {
							// If a user cannot access the site editor.
							document.location.href =
								'edit.php?post_type=wp_block';
						}
					},
				} );
			}

			return result;
		}, [
			history,
			isSiteEditor,
			canCreateTemplate,
			canCreatePatterns,
			isBlockBasedTheme,
		] );

		return {
			commands,
			isLoading: false,
		};
	};

const getGlobalStylesOpenCssCommands = () =>
	function useGlobalStylesOpenCssCommands() {
		const history = useHistory();
		const { canEditCSS, isBlockBasedTheme } = useSelect( ( select ) => {
			const {
				getEntityRecord,
				__experimentalGetCurrentGlobalStylesId,
				getCurrentTheme,
			} = select( coreStore );

			const globalStylesId = __experimentalGetCurrentGlobalStylesId();
			const globalStyles = globalStylesId
				? getEntityRecord( 'root', 'globalStyles', globalStylesId )
				: undefined;

			return {
				canEditCSS: !! globalStyles?._links?.[ 'wp:action-edit-css' ],
				isBlockBasedTheme: getCurrentTheme()?.is_block_theme,
			};
		}, [] );

		const commands = useMemo< CommandConfig[] >( () => {
			if ( ! canEditCSS || ! isBlockBasedTheme ) {
				return [];
			}

			return [
				{
					name: 'core/open-styles-css',
					label: __( 'Open additional CSS' ),
					keywords: [ __( 'custom CSS' ) ],
					category: 'view',
					callback: ( { close } ) => {
						close();
						goToStylesSection( history, '/css' );
					},
				},
			];
		}, [ history, canEditCSS, isBlockBasedTheme ] );

		return {
			isLoading: false,
			commands,
		};
	};

const getGlobalStylesOpenRevisionsCommands = () =>
	function useGlobalStylesOpenRevisionsCommands() {
		const history = useHistory();
		// In the classic site editor's edit mode, edit-site offers this command
		// instead, to open revisions in the editor's own Styles sidebar.
		const isClassicSiteEditorEditMode =
			isInClassicSiteEditor() &&
			getQueryArg( window.location.href, 'canvas' ) === 'edit';
		const { hasRevisions, isBlockBasedTheme } = useSelect( ( select ) => {
			const {
				getEntityRecord,
				__experimentalGetCurrentGlobalStylesId,
				getCurrentTheme,
			} = select( coreStore );

			const globalStylesId = __experimentalGetCurrentGlobalStylesId();
			const globalStyles = globalStylesId
				? getEntityRecord( 'root', 'globalStyles', globalStylesId )
				: undefined;

			return {
				hasRevisions:
					!! globalStyles?._links?.[ 'version-history' ]?.[ 0 ]
						?.count,
				isBlockBasedTheme: getCurrentTheme()?.is_block_theme,
			};
		}, [] );

		const commands = useMemo< CommandConfig[] >( () => {
			if (
				! hasRevisions ||
				! isBlockBasedTheme ||
				isClassicSiteEditorEditMode
			) {
				return [];
			}

			return [
				{
					name: 'core/edit-site/open-styles-revisions',
					label: __( 'Open style revisions' ),
					icon: backup,
					callback: ( { close } ) => {
						close();
						goToStylesSection( history, '/revisions' );
					},
				},
			];
		}, [
			history,
			hasRevisions,
			isBlockBasedTheme,
			isClassicSiteEditorEditMode,
		] );

		return {
			isLoading: false,
			commands,
		};
	};

const getGlobalStylesOpenRevisionsCommands = () =>
	function useGlobalStylesOpenRevisionsCommands() {
		const history = useHistory();
		// The classic site editor still loads when the extensible site editor
		// experiment is on, so check the page before the experiment.
		const isClassicSiteEditor = !! getPath(
			window.location.href
		)?.includes( 'site-editor.php' );
		// In the classic site editor's edit mode, edit-site offers this command
		// instead, to open revisions in the editor's own Styles sidebar.
		const isClassicSiteEditorEditMode =
			isClassicSiteEditor &&
			getQueryArg( window.location.href, 'canvas' ) === 'edit';
		const { hasRevisions, isBlockBasedTheme } = useSelect( ( select ) => {
			const {
				getEntityRecord,
				__experimentalGetCurrentGlobalStylesId,
				getCurrentTheme,
			} = select( coreStore );

			const globalStylesId = __experimentalGetCurrentGlobalStylesId();
			const globalStyles = globalStylesId
				? getEntityRecord( 'root', 'globalStyles', globalStylesId )
				: undefined;

			return {
				hasRevisions:
					!! globalStyles?._links?.[ 'version-history' ]?.[ 0 ]
						?.count,
				isBlockBasedTheme: getCurrentTheme()?.is_block_theme,
			};
		}, [] );

		const commands = useMemo< CommandConfig[] >( () => {
			if (
				! hasRevisions ||
				! isBlockBasedTheme ||
				isClassicSiteEditorEditMode
			) {
				return [];
			}

			return [
				{
					name: 'core/edit-site/open-styles-revisions',
					label: __( 'Open style revisions' ),
					icon: backup,
					callback: ( { close } ) => {
						close();

						if ( isClassicSiteEditor ) {
							history.navigate( '/styles?section=/revisions' );
						} else if (
							window.__experimentalExtensibleSiteEditor
						) {
							// This site editor's router only reads `p`, so
							// `section` goes inside it.
							document.location = addQueryArgs(
								getSiteEditorPage(),
								{ p: '/styles?section=/revisions' }
							);
						} else {
							document.location = addQueryArgs(
								getSiteEditorPage(),
								{
									p: '/styles',
									section: '/revisions',
								}
							);
						}
					},
				},
			];
		}, [
			history,
			hasRevisions,
			isBlockBasedTheme,
			isClassicSiteEditor,
			isClassicSiteEditorEditMode,
		] );

		return {
			isLoading: false,
			commands,
		};
	};

export function useSiteEditorNavigationCommands( isNetworkAdmin?: boolean ) {
	useCommandLoader( {
		name: 'core/edit-site/navigate-pages',
		hook: getNavigationCommandLoaderPerPostType( 'page' ),
		disabled: isNetworkAdmin,
	} );
	useCommandLoader( {
		name: 'core/edit-site/navigate-posts',
		hook: getNavigationCommandLoaderPerPostType( 'post' ),
		disabled: isNetworkAdmin,
	} );
	useCommandLoader( {
		name: 'core/edit-site/navigate-templates',
		hook: getNavigationCommandLoaderPerTemplate( 'wp_template' ),
		disabled: isNetworkAdmin,
	} );
	useCommandLoader( {
		name: 'core/edit-site/navigate-template-parts',
		hook: getNavigationCommandLoaderPerTemplate( 'wp_template_part' ),
		disabled: isNetworkAdmin,
	} );
	useCommandLoader( {
		name: 'core/edit-site/basic-navigation',
		hook: getSiteEditorBasicNavigationCommands(),
		context: 'site-editor',
		disabled: isNetworkAdmin,
	} );
	useCommandLoader( {
		name: 'core/edit-site/global-styles-css',
		hook: getGlobalStylesOpenCssCommands(),
		disabled: isNetworkAdmin,
	} );
	useCommandLoader( {
		name: 'core/edit-site/open-styles-revisions',
		hook: getGlobalStylesOpenRevisionsCommands(),
		disabled: isNetworkAdmin,
	} );
}
