import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { __, _x, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';
import { addQueryArgs } from '@wordpress/url';
import apiFetch from '@wordpress/api-fetch';
import { parse, __unstableSerializeAndClean } from '@wordpress/blocks';
import { decodeEntities } from '@wordpress/html-entities';
import { dateI18n, getSettings as getDateSettings } from '@wordpress/date';
import isTemplateRevertable from './utils/is-template-revertable';
import { buildRevisionsPageQuery } from './private-selectors';
import {
	BROWSER_BACKUP_NOTICE_ID,
	EDITOR_INTENTS,
	EDITOR_INTENT_EDIT,
	EDITOR_INTENT_SUGGEST,
	STORE_NAME,
	SUGGEST_LOCKED_POST_FIELDS,
} from './constants';
import {
	getDeviceTypeByCanvasWidth,
	VIEWPORT_STATE_BY_DEVICE_TYPE,
} from '../utils/device-type';
import { withoutSuggestPostEditGuard } from './suggest-post-edit-guard';
import { isSuggestIntentAvailable } from '../components/suggestion-mode/gate';
import { unlock } from '../lock-unlock';
import type {
	EditorThunkArgs,
	PostFieldProposal,
	PostRecord,
	RestorableFields,
	TemplateItem,
	TemplateToRevert,
} from './types';
import type { EditorIntent } from './constants';
export * from '../dataviews/store/private-actions';

/**
 * Returns an action object used to set which template is currently being used/edited.
 *
 * @param id Template Id.
 *
 * @return Action object.
 */
export function setCurrentTemplateId( id: string | null ) {
	return {
		type: 'SET_CURRENT_TEMPLATE_ID',
		id,
	};
}

/**
 * Create a block based template.
 *
 * @param template Template to create and assign.
 */
export const createTemplate =
	( template: Record< string, unknown > ) =>
	async ( { select, dispatch, registry }: EditorThunkArgs ) => {
		const savedTemplate = await registry
			.dispatch( coreStore )
			.saveEntityRecord( 'postType', 'wp_template', template );
		registry
			.dispatch( coreStore )
			.editEntityRecord(
				'postType',
				select.getCurrentPostType() as string,
				select.getCurrentPostId() as string | number,
				{
					template: ( savedTemplate as { slug?: string } ).slug,
				}
			);
		const { defaultRenderingMode, renderingMode } =
			select.getEditorSettings();
		registry
			.dispatch( noticesStore )
			.createSuccessNotice(
				__( "Custom template created. You're in template mode now." ),
				{
					type: 'snackbar',
					// An editor with a fixed rendering mode has no other mode
					// to go back to, so the action is not offered.
					actions: renderingMode
						? []
						: [
								{
									label: __( 'Back' ),
									onClick: () =>
										dispatch.setRenderingMode(
											defaultRenderingMode
										),
								},
							],
				}
			);
		return savedTemplate;
	};

/**
 * Update the provided block types to be visible.
 *
 * @param blockNames Names of block types to show.
 */
export const showBlockTypes =
	( blockNames: string | string[] ) =>
	( { registry }: EditorThunkArgs ) => {
		const existingBlockNames =
			( registry
				.select( preferencesStore )
				.get( 'core', 'hiddenBlockTypes' ) as string[] | undefined ) ??
			[];

		const newBlockNames = existingBlockNames.filter(
			( type ) =>
				! (
					Array.isArray( blockNames ) ? blockNames : [ blockNames ]
				).includes( type )
		);

		registry
			.dispatch( preferencesStore )
			.set( 'core', 'hiddenBlockTypes', newBlockNames );
	};

/**
 * Update the provided block types to be hidden.
 *
 * @param blockNames Names of block types to hide.
 */
export const hideBlockTypes =
	( blockNames: string | string[] ) =>
	( { registry }: EditorThunkArgs ) => {
		const existingBlockNames =
			( registry
				.select( preferencesStore )
				.get( 'core', 'hiddenBlockTypes' ) as string[] | undefined ) ??
			[];

		const mergedBlockNames = new Set( [
			...existingBlockNames,
			...( Array.isArray( blockNames ) ? blockNames : [ blockNames ] ),
		] );

		registry
			.dispatch( preferencesStore )
			.set( 'core', 'hiddenBlockTypes', [ ...mergedBlockNames ] );
	};

/**
 * Reverts a template to its original theme-provided file.
 *
 * @param template            The template to revert.
 * @param [options]
 * @param [options.allowUndo] Whether to allow the user to undo
 *                            reverting the template. Default true.
 */
export const revertTemplate =
	( template: TemplateToRevert, { allowUndo = true } = {} ) =>
	async ( { registry }: EditorThunkArgs ) => {
		const noticeId = 'edit-site-template-reverted';
		registry.dispatch( noticesStore ).removeNotice( noticeId );
		if ( ! isTemplateRevertable( template ) ) {
			registry
				.dispatch( noticesStore )
				.createErrorNotice( __( 'This template is not revertable.' ), {
					type: 'snackbar',
				} );
			return;
		}

		try {
			const templateEntityConfig = registry
				.select( coreStore )
				.getEntityConfig( 'postType', template.type );

			if ( ! templateEntityConfig ) {
				registry
					.dispatch( noticesStore )
					.createErrorNotice(
						__(
							'The editor has encountered an unexpected error. Please reload.'
						),
						{ type: 'snackbar' }
					);
				return;
			}

			const fileTemplatePath = addQueryArgs(
				`${ templateEntityConfig.baseURL }/${ template.id }`,
				{ context: 'edit', source: template.origin }
			);

			const fileTemplate = ( await apiFetch( {
				path: fileTemplatePath,
			} ) ) as PostRecord | undefined;
			if ( ! fileTemplate ) {
				registry
					.dispatch( noticesStore )
					.createErrorNotice(
						__(
							'The editor has encountered an unexpected error. Please reload.'
						),
						{ type: 'snackbar' }
					);
				return;
			}

			const serializeBlocks = ( {
				blocks: blocksForSerialization = [],
			}: {
				blocks?: Parameters< typeof __unstableSerializeAndClean >[ 0 ];
			} ) => __unstableSerializeAndClean( blocksForSerialization );

			const edited = registry
				.select( coreStore )
				.getEditedEntityRecord(
					'postType',
					template.type,
					template.id
				) as PostRecord;

			// We are fixing up the undo level here to make sure we can undo
			// the revert in the header toolbar correctly.
			registry.dispatch( coreStore ).editEntityRecord(
				'postType',
				template.type,
				template.id,
				{
					content: serializeBlocks, // Required to make the `undo` behave correctly.
					blocks: edited.blocks, // Required to revert the blocks in the editor.
					source: 'custom', // required to avoid turning the editor into a dirty state
				},
				{
					undoIgnore: true, // Required to merge this edit with the last undo level.
				}
			);

			const blocks = parse(
				( fileTemplate?.content as { raw?: string } | undefined )
					?.raw as string
			);
			registry
				.dispatch( coreStore )
				.editEntityRecord(
					'postType',
					template.type,
					fileTemplate.id as string | number,
					{
						content: serializeBlocks,
						blocks,
						source: 'theme',
					}
				);

			if ( allowUndo ) {
				const undoRevert = () => {
					registry
						.dispatch( coreStore )
						.editEntityRecord(
							'postType',
							template.type,
							edited.id as string | number,
							{
								content: serializeBlocks,
								blocks: edited.blocks,
								source: 'custom',
							}
						);
				};

				registry
					.dispatch( noticesStore )
					.createSuccessNotice( __( 'Template reset.' ), {
						type: 'snackbar',
						id: noticeId,
						actions: [
							{
								label: __( 'Undo' ),
								onClick: undoRevert,
							},
						],
					} );
			}
		} catch ( error ) {
			const errorMessage =
				( error as { message?: string } ).message &&
				( error as { code?: string } ).code !== 'unknown_error'
					? ( error as { message: string } ).message
					: __( 'Template revert failed. Please reload.' );
			registry
				.dispatch( noticesStore )
				.createErrorNotice( errorMessage, { type: 'snackbar' } );
		}
	};

/**
 * Action that removes an array of templates, template parts or patterns.
 *
 * @param items An array of template,template part or pattern objects to remove.
 */
export const removeTemplates =
	( items: TemplateItem[] ) =>
	async ( { registry }: EditorThunkArgs ) => {
		const isResetting = items.every( ( item ) => item?.has_theme_file );

		const promiseResult = await Promise.allSettled(
			items.map( ( item ) => {
				return registry
					.dispatch( coreStore )
					.deleteEntityRecord(
						'postType',
						item.type,
						item.id,
						{ force: true },
						{ throwOnError: true }
					);
			} )
		);

		// If all the promises were fulfilled with success.
		if ( promiseResult.every( ( { status } ) => status === 'fulfilled' ) ) {
			let successMessage;

			if ( items.length === 1 ) {
				// Depending on how the entity was retrieved its title might be
				// an object or simple string.
				let title!: string;
				if ( typeof items[ 0 ].title === 'string' ) {
					title = items[ 0 ].title;
				} else if ( typeof items[ 0 ].title?.rendered === 'string' ) {
					title = items[ 0 ].title.rendered;
				} else if ( typeof items[ 0 ].title?.raw === 'string' ) {
					title = items[ 0 ].title.raw;
				}
				successMessage = isResetting
					? sprintf(
							/* translators: %s: The template/part's name. */
							__( '"%s" reset.' ),
							decodeEntities( title )
						)
					: sprintf(
							/* translators: %s: The template/part's name. */
							_x( '"%s" deleted.', 'template part' ),
							decodeEntities( title )
						);
			} else {
				successMessage = isResetting
					? __( 'Items reset.' )
					: __( 'Items deleted.' );
			}

			registry
				.dispatch( noticesStore )
				.createSuccessNotice( successMessage, {
					type: 'snackbar',
					id: 'editor-template-deleted-success',
				} );
		} else {
			// If there was at lease one failure.
			let errorMessage;
			// If we were trying to delete a single template.
			if ( promiseResult.length === 1 ) {
				if (
					(
						promiseResult[ 0 ] as {
							reason?: { message?: string };
						}
					 ).reason?.message
				) {
					errorMessage = (
						promiseResult[ 0 ] as { reason: { message: string } }
					 ).reason.message;
				} else {
					errorMessage = isResetting
						? __( 'An error occurred while reverting the item.' )
						: __( 'An error occurred while deleting the item.' );
				}
				// If we were trying to delete a multiple templates
			} else {
				const errorMessages = new Set< string >();
				const failedPromises = promiseResult.filter(
					( result ): result is PromiseRejectedResult =>
						result.status === 'rejected'
				);
				for ( const failedPromise of failedPromises ) {
					if (
						(
							failedPromise.reason as
								{ message?: string } | undefined
						 )?.message
					) {
						errorMessages.add(
							( failedPromise.reason as { message: string } )
								.message
						);
					}
				}
				if ( errorMessages.size === 0 ) {
					errorMessage = __(
						'An error occurred while deleting the items.'
					);
				} else if ( errorMessages.size === 1 ) {
					errorMessage = isResetting
						? sprintf(
								/* translators: %s: an error message */
								__(
									'An error occurred while reverting the items: %s'
								),
								[ ...errorMessages ][ 0 ]
							)
						: sprintf(
								/* translators: %s: an error message */
								__(
									'An error occurred while deleting the items: %s'
								),
								[ ...errorMessages ][ 0 ]
							);
				} else {
					errorMessage = isResetting
						? sprintf(
								/* translators: %s: a list of comma separated error messages */
								__(
									'Some errors occurred while reverting the items: %s'
								),
								[ ...errorMessages ].join( ',' )
							)
						: sprintf(
								/* translators: %s: a list of comma separated error messages */
								__(
									'Some errors occurred while deleting the items: %s'
								),
								[ ...errorMessages ].join( ',' )
							);
				}
			}
			registry
				.dispatch( noticesStore )
				.createErrorNotice( errorMessage, { type: 'snackbar' } );
		}
	};

/**
 * Set the default rendering mode preference for the current post type.
 *
 * @param {string} mode The rendering mode to set as default.
 */
export const setDefaultRenderingMode =
	( mode: string ) =>
	( { select, registry }: EditorThunkArgs ) => {
		const postType = select.getCurrentPostType() as string;
		const theme = registry
			.select( coreStore )
			.getCurrentTheme()?.stylesheet;
		const renderingModes =
			(
				registry
					.select( preferencesStore )
					.get( 'core', 'renderingModes' ) as
					Record< string, Record< string, string > > | undefined
			 )?.[ theme! ] ?? {};

		if ( renderingModes[ postType ] === mode ) {
			return;
		}

		const newModes = {
			[ theme! ]: {
				...renderingModes,
				[ postType ]: mode,
			},
		};

		registry
			.dispatch( preferencesStore )
			.set( 'core', 'renderingModes', newModes );
	};

/**
 * Set the current global styles navigation path.
 *
 * @param path The navigation path.
 * @return Action object.
 */
export function setStylesPath( path: string ) {
	return {
		type: 'SET_STYLES_PATH',
		path,
	};
}

/**
 * Set whether the stylebook is visible.
 *
 * @param show Whether to show the stylebook.
 * @return Action object.
 */
export function setShowStylebook( show: boolean ) {
	return {
		type: 'SET_SHOW_STYLEBOOK',
		show,
	};
}

/**
 * Reset the global styles navigation to initial state.
 *
 * @return Action object.
 */
export function resetStylesNavigation() {
	return {
		type: 'RESET_STYLES_NAVIGATION',
	};
}

/**
 * Set the width of the canvas.
 *
 * @param width The width of the canvas in pixels.
 */
export function setCanvasWidth( width: number | undefined ) {
	return ( { dispatch, registry }: EditorThunkArgs ) => {
		dispatch( {
			type: 'SET_CANVAS_WIDTH',
			width,
		} );

		const blockEditorSelect = unlock( registry.select( blockEditorStore ) );

		// While Responsive editing is enabled, the canvas width also drives the
		// viewport style state, whether changed via the device preview or by
		// manually resizing the canvas.
		if ( blockEditorSelect.isResponsiveEditing() ) {
			const viewportSettings =
				blockEditorSelect.getSettings().__experimentalFeatures
					?.viewport;
			const deviceType = getDeviceTypeByCanvasWidth(
				width,
				viewportSettings
			);
			unlock(
				registry.dispatch( blockEditorStore )
			).setStyleStateViewport(
				( VIEWPORT_STATE_BY_DEVICE_TYPE as Record< string, string > )[
					deviceType
				] ?? 'default'
			);
		}
	};
}

/**
 * Set the calculated canvas height for the footer viewport status.
 *
 * @param height Canvas height in pixels, or undefined when unconstrained.
 * @return Action object.
 */
export function setCanvasHeight( height: number | undefined ) {
	return {
		type: 'SET_CANVAS_HEIGHT',
		height,
	};
}

/**
 * Set the measured canvas width without changing the requested width.
 *
 * @param width Rendered canvas width in pixels.
 * @return Action object.
 */
export function setPhysicalCanvasWidth( width: number | undefined ) {
	return {
		type: 'SET_PHYSICAL_CANVAS_WIDTH',
		width,
	};
}

/**
 * Set the current revision ID for revisions preview mode.
 * Pass a revision ID to enter revisions mode, or null to exit.
 *
 * @param revisionId The revision ID, or null to exit revisions mode.
 * @return Action object.
 */
export function setCurrentRevisionId( revisionId: number | null ) {
	return {
		type: 'SET_CURRENT_REVISION_ID',
		revisionId,
	};
}

/**
 * Set the current revisions page number and select the newest
 * revision on that page once it loads.
 *
 * @param page The page number.
 */
export const setRevisionPage =
	( page: number ) =>
	async ( { dispatch, select, registry }: EditorThunkArgs ) => {
		const postType = select.getCurrentPostType() as string;
		const postId = select.getCurrentPostId() as string | number;
		const entityConfig = registry
			.select( coreStore )
			.getEntityConfig( 'postType', postType );
		const revisionKey = entityConfig?.revisionKey || 'id';

		const revisions = await registry
			.resolveSelect( coreStore )
			.getRevisions(
				'postType',
				postType,
				postId,
				buildRevisionsPageQuery( revisionKey, page )
			);

		registry.batch( () => {
			dispatch( { type: 'SET_REVISION_PAGE', page } );
			if ( revisions?.length ) {
				dispatch.setCurrentRevisionId(
					( revisions[ 0 ] as Record< string, unknown > )[
						revisionKey
					]
				);
			}
		} );
	};

function createRevisionsLoadFailedNotice(
	registry: EditorThunkArgs[ 'registry' ]
) {
	registry
		.dispatch( noticesStore )
		.createNotice( 'warning', __( 'Revisions could not be loaded.' ), {
			type: 'snackbar',
			id: 'editor-revisions-load-failed',
		} );
}

/**
 * Open a revision from a shared URL and select the page that contains it.
 *
 * @param revisionId The revision ID to open.
 */
export const openRevision =
	( revisionId: number ) =>
	async ( { dispatch, select, registry }: EditorThunkArgs ) => {
		// Set the revision before loading its page so the canvas and slider
		// can show loading states.
		dispatch.setCurrentRevisionId( revisionId );

		const postType = select.getCurrentPostType() as string;
		const postId = select.getCurrentPostId() as string | number;
		const entityConfig = registry
			.select( coreStore )
			.getEntityConfig( 'postType', postType );
		const revisionKey = entityConfig?.revisionKey || 'id';

		// Fetch all IDs in the slider's order so the revision's index points
		// to the right page.
		const revisions = await registry
			.resolveSelect( coreStore )
			.getRevisions( 'postType', postType, postId, {
				per_page: -1,
				context: 'edit',
				orderby: 'date',
				order: 'desc',
				_fields: revisionKey,
			} );

		// Ignore stale results if the user navigated during the request.
		if ( select.getCurrentRevisionId() !== revisionId ) {
			return;
		}

		// core-data swallows request errors, so a missing result means the
		// request failed. Keep the selection so a reload can try again.
		if ( ! revisions ) {
			createRevisionsLoadFailedNotice( registry );
			return;
		}

		const index = revisions.findIndex(
			( revision ) =>
				( revision as Record< string, unknown > )[ revisionKey ] ===
				revisionId
		);
		if ( index === -1 ) {
			// Autosaves can be missing from the collection when revisions are
			// disabled. Fetch the record directly so a request failure is not
			// mistaken for a 404.
			let revision;
			try {
				revision = await apiFetch( {
					path: addQueryArgs(
						entityConfig!.getRevisionsUrl( postId, revisionId ),
						{ context: 'edit' }
					),
				} );
			} catch ( error ) {
				if ( select.getCurrentRevisionId() !== revisionId ) {
					return;
				}
				if (
					( error as { data?: { status?: number } } )?.data
						?.status !== 404
				) {
					createRevisionsLoadFailedNotice( registry );
					return;
				}

				dispatch.setCurrentRevisionId( null );
				registry
					.dispatch( noticesStore )
					.createNotice( 'warning', __( 'Invalid revision ID.' ), {
						type: 'snackbar',
						id: 'editor-revision-invalid',
					} );
				return;
			}

			if ( select.getCurrentRevisionId() !== revisionId ) {
				return;
			}
			if ( ! revision ) {
				createRevisionsLoadFailedNotice( registry );
				return;
			}
			await registry
				.dispatch( coreStore )
				.receiveRevisions( 'postType', postType, postId, revision, {
					context: 'edit',
				} );
			return;
		}

		const page = Math.floor( index / select.getRevisionsPerPage() ) + 1;
		if ( page !== select.getRevisionPage() ) {
			// `setRevisionPage()` would replace the deep-linked revision with
			// the newest revision on the page.
			dispatch( { type: 'SET_REVISION_PAGE', page } );
		}
	};

/**
 * Set whether the revision diff highlighting is shown.
 *
 * @param {boolean} showDiff Whether to show diff highlighting.
 * @return {Object} Action object.
 */
export function setShowRevisionDiff( showDiff: boolean ) {
	return {
		type: 'SET_SHOW_REVISION_DIFF',
		showDiff,
	};
}

/**
 * Opens the revisions view on the backup kept in the browser, compared with
 * what the editor shows. Nothing is saved.
 *
 * @param backup         The backup.
 * @param backup.title   The backed up title.
 * @param backup.content The backed up content.
 * @param backup.excerpt The backed up excerpt.
 * @param backup.time    When the backup was made, in milliseconds.
 * @return Action object.
 */
export function viewBrowserBackup( {
	title,
	content,
	excerpt,
	time,
}: {
	title: string;
	content: string;
	excerpt: string;
	time?: number;
} ) {
	return {
		type: 'VIEW_BROWSER_BACKUP',
		backup: {
			date: time ? new Date( time ).toISOString() : undefined,
			title: { raw: title },
			content: { raw: content },
			excerpt: { raw: excerpt },
		},
	};
}

/**
 * Replaces the editor's content with the browser backup shown in the
 * revisions view. Like any edit, it is saved by the next save or autosave.
 *
 * For unpublished posts, the current content is saved first so that it is kept
 * as a revision.
 */
export const restoreBrowserBackup =
	() =>
	async ( { select, dispatch, registry }: EditorThunkArgs ) => {
		const backup = select.getBrowserBackup();
		if ( ! backup ) {
			return;
		}

		// A save that is already in progress would make the save below a
		// no-op, so wait for it to finish.
		if ( select.isSavingPost() ) {
			await new Promise< void >( ( resolve ) => {
				const unsubscribe = registry.subscribe( () => {
					if ( ! select.isSavingPost() ) {
						unsubscribe();
						resolve();
					}
				}, STORE_NAME );
			} );
		}

		// Save the current content first so that it is stored as a revision.
		if (
			shouldSaveBeforeRestore( select, {
				title: ( backup.title as { raw: string } ).raw,
				content: ( backup.content as { raw: string } ).raw,
				excerpt: ( backup.excerpt as { raw: string } ).raw,
			} )
		) {
			await dispatch.savePost();
			if ( didSaveFail( select ) ) {
				registry.dispatch( noticesStore ).createErrorNotice(
					__(
						'The backup was not restored because the current version of the post could not be saved first. Your content has not been changed.'
					),
					// Revisions mode does not show inline notices, so use
					// a snackbar.
					{
						type: 'snackbar',
						explicitDismiss: true,
						id: 'editor-revision-restore-failed',
					}
				);
				return;
			}
		}

		dispatch.setCurrentRevisionId( null );
		dispatch.editPost( {
			title: ( backup.title as { raw: string } ).raw,
			excerpt: ( backup.excerpt as { raw: string } ).raw,
		} );
		dispatch.resetEditorBlocks(
			parse( ( backup.content as { raw: string } ).raw )
		);
		registry
			.dispatch( noticesStore )
			.removeNotice( BROWSER_BACKUP_NOTICE_ID );

		// Replaces the "Draft saved" notice of the save above, which is about
		// the previous content, not the restored backup.
		registry
			.dispatch( noticesStore )
			.createSuccessNotice( __( 'Backup restored.' ), {
				type: 'snackbar',
				id: 'editor-save',
			} );
	};

/**
 * Creates the notice shown when a revision is not restored because the post
 * is saving.
 *
 * @param {Object} registry The data registry.
 */
function createRestoreWhileSavingNotice(
	registry: EditorThunkArgs[ 'registry' ]
) {
	registry.dispatch( noticesStore ).createErrorNotice(
		__(
			'The revision could not be restored while the post is saving. Wait for the save to finish, then try again.'
		),
		// Revisions mode does not show inline notices, so use a snackbar.
		{
			type: 'snackbar',
			explicitDismiss: true,
			id: 'editor-revision-restore-failed',
		}
	);
}

/**
 * Statuses where saving the post does not change what visitors can see.
 */
const UNPUBLISHED_POST_STATUSES = [ 'auto-draft', 'draft', 'pending' ];

/**
 * Returns whether the given post fields differ from the edits a restore would
 * apply.
 *
 * @param fields         The post's title, content, excerpt, and meta.
 * @param fields.title   The post title.
 * @param fields.content The post content.
 * @param fields.excerpt The post excerpt.
 * @param fields.meta    The post meta.
 * @param edits          The edits the restore would apply.
 * @return Whether restoring would replace different content.
 */
function hasContentToReplace(
	fields: RestorableFields,
	edits: RestorableFields
): boolean {
	const hasDifferentFields = (
		[ 'title', 'content', 'excerpt' ] as const
	 ).some(
		( attribute ) =>
			edits[ attribute ] !== undefined &&
			fields[ attribute ] !== edits[ attribute ]
	);
	if ( hasDifferentFields || edits.meta === undefined ) {
		return hasDifferentFields;
	}

	// Meta includes footnotes, which are not part of the post content. A
	// difference in key order is treated as a change, which only means an
	// extra save.
	return Object.keys( edits.meta ).some(
		( key ) =>
			JSON.stringify( fields.meta?.[ key ] ) !==
			JSON.stringify( edits.meta![ key ] )
	);
}

/**
 * Returns whether the last save of the current post failed. A save that was
 * stopped before the request, such as by an `editor.preSavePost` filter, does
 * not record a save error, so a post that is still dirty is treated as failed.
 *
 * @param select The editor store selectors.
 * @return Whether the save failed.
 */
function didSaveFail( select: EditorThunkArgs[ 'select' ] ): boolean {
	return select.didPostSaveRequestFail() || select.isEditedPostDirty();
}

/**
 * Returns whether the current content should be saved before a restore
 * replaces it: the post is saveable, neither its saved nor its edited status
 * is public, and the restore would change it.
 *
 * @param select The editor store selectors.
 * @param edits  The edits the restore would apply.
 * @return Whether to save first.
 */
function shouldSaveBeforeRestore(
	select: EditorThunkArgs[ 'select' ],
	edits: RestorableFields
): boolean {
	return (
		select.isEditedPostSaveable() &&
		UNPUBLISHED_POST_STATUSES.includes(
			select.getCurrentPostAttribute( 'status' ) as string
		) &&
		UNPUBLISHED_POST_STATUSES.includes(
			select.getEditedPostAttribute( 'status' ) as string
		) &&
		hasContentToReplace(
			{
				title: select.getEditedPostAttribute( 'title' ) as
					string | undefined,
				content: select.getEditedPostContent(),
				excerpt: select.getEditedPostAttribute( 'excerpt' ) as
					string | undefined,
				meta: select.getEditedPostAttribute( 'meta' ) as
					Record< string, unknown > | undefined,
			},
			edits
		)
	);
}

/**
 * Restore a revision by replacing the current content with the revision's content
 * and auto-saving.
 *
 * For unpublished posts, the current content is saved first so that it is kept
 * as a revision. Otherwise content that only exists in the editor or in an
 * autosave could be lost when the restored revision is saved.
 *
 * @param revisionId The revision ID to restore.
 */
export const restoreRevision =
	( revisionId: number ) =>
	async ( { select, dispatch, registry }: EditorThunkArgs ) => {
		const postType = select.getCurrentPostType() as string;
		const postId = select.getCurrentPostId() as string | number;

		const entityConfig = registry
			.select( coreStore )
			.getEntityConfig( 'postType', postType );
		const revisionKey = entityConfig?.revisionKey || 'id';

		// Use resolveSelect to ensure the revision is fetched if not yet
		// in the store. The _fields parameter matches the query used by
		// getRevisions so the result is served from cache without an
		// extra API call.
		const revision = ( await registry
			.resolveSelect( coreStore )
			.getRevision( 'postType', postType, postId, revisionId, {
				context: 'edit',
				_fields: [
					...new Set( [
						'id',
						'date',
						'modified',
						'author',
						'meta',
						'title',
						'excerpt',
						'content.raw',
						revisionKey,
					] ),
				].join(),
			} ) ) as PostRecord | undefined;

		if ( ! revision ) {
			return;
		}

		// Build the edits object with all restorable fields from the revision.
		const edits: RestorableFields & { blocks: undefined } = {
			blocks: undefined,
			content: ( revision.content as { raw?: string } ).raw,
		};
		if ( ( revision.title as { raw?: string } )?.raw !== undefined ) {
			edits.title = ( revision.title as { raw?: string } ).raw;
		}
		if ( ( revision.excerpt as { raw?: string } )?.raw !== undefined ) {
			edits.excerpt = ( revision.excerpt as { raw?: string } ).raw;
		}
		if ( revision.meta !== undefined ) {
			edits.meta = revision.meta;
		}

		// A save that is already in progress would make the save below a
		// no-op, so the current content could not be kept.
		if ( select.isSavingPost() ) {
			createRestoreWhileSavingNotice( registry );
			return;
		}

		// Save the current content first so that it is stored as a revision
		// and the restore can be undone. Only do this when neither the saved
		// nor the edited status is public, so that unsaved edits are not
		// published. A post that can't be saved has no title, content, or
		// excerpt to keep.
		if ( shouldSaveBeforeRestore( select, edits ) ) {
			await dispatch.savePost();
			if ( didSaveFail( select ) ) {
				registry.dispatch( noticesStore ).createErrorNotice(
					__(
						'The revision was not restored because the current version of the post could not be saved first. Your content has not been changed.'
					),
					// Revisions mode does not show inline notices, so use
					// a snackbar.
					{
						type: 'snackbar',
						explicitDismiss: true,
						id: 'editor-revision-restore-failed',
					}
				);
				return;
			}
		}

		// Keep the saved fields that the restore replaces, so it can be undone.
		const previousFields: RestorableFields = {
			title: select.getCurrentPostAttribute( 'title' ) as
				string | undefined,
			content: select.getCurrentPostAttribute( 'content' ) as
				string | undefined,
			excerpt: select.getCurrentPostAttribute( 'excerpt' ) as
				string | undefined,
		};
		if ( edits.meta !== undefined ) {
			const savedMeta =
				( select.getCurrentPostAttribute( 'meta' ) as
					Record< string, unknown > | undefined ) ?? {};
			previousFields.meta = Object.fromEntries(
				Object.keys( edits.meta ).map( ( key ) => [
					key,
					savedMeta[ key ],
				] )
			);
		}

		// Check again, as an autosave may have started during the save above.
		// Nothing has been changed yet, so it is safe to stop here.
		if ( select.isSavingPost() ) {
			createRestoreWhileSavingNotice( registry );
			return;
		}

		// Apply edits and save.
		dispatch.editPost( edits );

		// Exit revisions mode.
		dispatch.setCurrentRevisionId( null );

		// Save the post to persist the restored revision.
		await dispatch.savePost();
		if ( didSaveFail( select ) ) {
			// The restored content is only in the editor. If the post was
			// saved above, it is now newer than the autosave, and the autosave
			// can be deleted the next time the editor loads.
			registry
				.dispatch( noticesStore )
				.createErrorNotice(
					__(
						'The revision was restored in the editor but could not be saved. Save the post before leaving this page to keep the restored content.'
					),
					{ id: 'editor-revision-restore-failed' }
				);
			return;
		}

		// The saved post is now newer than any autosave, so the
		// autosave notice is stale.
		registry.dispatch( noticesStore ).removeNotice( 'autosave-exists' );

		const undoRestore = async () => {
			// The editor may have moved on to a different post.
			if (
				select.getCurrentPostId() !== postId ||
				select.getCurrentPostType() !== postType
			) {
				return;
			}

			if ( select.isSavingPost() ) {
				registry
					.dispatch( noticesStore )
					.createErrorNotice(
						__(
							'The restore could not be undone while the post is saving. Wait for the save to finish, then try again.'
						),
						{ id: 'editor-revision-restore-failed' }
					);
				return;
			}

			dispatch.editPost( { blocks: undefined, ...previousFields } );
			await dispatch.savePost();
			if ( didSaveFail( select ) ) {
				return;
			}

			registry
				.dispatch( noticesStore )
				.createSuccessNotice( __( 'Restore undone.' ), {
					type: 'snackbar',
					id: 'editor-revision-restore-undone',
				} );
		};

		// Show success notice, with an Undo action when there is something
		// to undo.
		const canUndo = hasContentToReplace( previousFields, edits );
		registry.dispatch( noticesStore ).createSuccessNotice(
			sprintf(
				/* translators: %s: Date and time of the revision. */
				__( 'Restored to revision from %s.' ),
				dateI18n( getDateSettings().formats.datetime, revision.date! )
			),
			{
				type: 'snackbar',
				id: 'editor-revision-restored',
				...( canUndo && {
					actions: [
						{
							label: __( 'Undo' ),
							onClick: undoRestore,
						},
					],
				} ),
			}
		);
	};

/**
 * Record whether Undo would withdraw a pending suggestion the core-data history
 * does not hold. Dispatched by the suggestion undo guard.
 *
 * @param {boolean} hasSuggestionUndo Whether a suggestion can be undone.
 * @return {Object} Action object.
 */
export function setHasSuggestionUndo( hasSuggestionUndo ) {
	return {
		type: 'SET_HAS_SUGGESTION_UNDO',
		hasSuggestionUndo,
	};
}

/**
 * Hold a post field proposal made while suggesting.
 *
 * @param id       Proposal id: the post field, or `meta.<key>`.
 * @param proposal `{ attribute, key?, baseline, proposed }`.
 * @return Action object.
 */
export function setPostFieldProposal( id: string, proposal: PostFieldProposal ) {
	return { type: 'SET_POST_FIELD_PROPOSAL', id, proposal };
}

/**
 * Drop a post field proposal, once it is resolved.
 *
 * @param id Proposal id.
 * @return Action object.
 */
export function clearPostFieldProposal( id: string ) {
	return { type: 'CLEAR_POST_FIELD_PROPOSAL', id };
}

/**
 * Apply post edits a reviewer accepted from a suggestion. They reach the
 * post even while suggesting: the Suggestion mode guard is what refuses
 * every other post-level edit, and accepting is the decision it waits for.
 *
 * @param edits Post edits.
 */
export const applyPostFieldSuggestion =
	( edits: Record< string, unknown > ) =>
	( { select, registry }: EditorThunkArgs ) => {
		const { id, type } = select.getCurrentPost();
		withoutSuggestPostEditGuard( () =>
			registry
				.dispatch( coreStore )
				.editEntityRecord(
					'postType',
					type as string,
					id as string | number,
					edits
				)
		);
	};

/**
 * Select a note by its ID, or clear the selection.
 *
 * @param {undefined|number|'new'} noteId          The note ID to select, 'new' to open the new note form, or undefined to clear.
 * @param {Object}                 [options]       Optional options for the selection.
 * @param {boolean}                [options.focus] Whether to focus the selected note. Default false.
 * @return {Object} Action object.
 */
export function selectNote(
	noteId: number | 'new' | undefined,
	options: { focus?: boolean } = { focus: false }
) {
	return {
		type: 'SELECT_NOTE',
		noteId,
		options,
	};
}

/**
 * Sets the current editor intent.
 *
 * The intent represents the user's editing purpose: directly editing content
 * (`edit`), or suggesting changes that the author can accept or reject
 * (`suggest`).
 *
 * The intent is *session-scoped* — held in the editor reducer (not the
 * preferences store), so reloading the editor always returns to `edit`.
 * Persisting suggest across reloads surprises users who don't realize
 * they left the editor in a non-default state.
 *
 * Unknown intents are silently rejected (no dispatch, no announcement) so
 * typos from a bookmarklet, browser extension, or third-party plugin can't
 * poison the editor state; valid values are listed in `EDITOR_INTENTS`.
 *
 * `suggest` is refused outright when the visual editor is unavailable. It is
 * a visual-only intent — suggestions live as inline markers the code editor
 * cannot render — so a user with "Disable the visual editor when writing" set
 * has nowhere to suggest. Refusing here covers the keyboard shortcut and any
 * programmatic dispatch; the intent menu offers the choice disabled.
 *
 * `suggest` is also refused, silently, without the Suggestion mode experiment
 * or on a post type that does not support notes: neither offers the intent.
 *
 * @param intent The editor intent to set.
 */
export const setEditorIntent =
	( intent: EditorIntent ) =>
	( { select, dispatch, registry }: EditorThunkArgs ) => {
		if ( ! EDITOR_INTENTS.includes( intent ) ) {
			return;
		}

		// A suggestion is a note, and the capture only runs with the
		// experiment on, so anywhere else the intent would lock the editor
		// with no menu to leave it.
		if (
			intent === EDITOR_INTENT_SUGGEST &&
			! isSuggestIntentAvailable( registry.select )
		) {
			return;
		}

		/*
		 * Suggesting needs the visual canvas: a suggestion is an inline
		 * marker in block content, and the code editor - the only surface
		 * left when rich editing is off - has nowhere to render one and
		 * re-parses whatever it hands back. Refuse rather than force the
		 * visual editor on someone who turned it off in their profile.
		 */
		if (
			intent === EDITOR_INTENT_SUGGEST &&
			! select.getEditorSettings().richEditingEnabled
		) {
			const refusal = __(
				'Suggesting needs the visual editor. Enable it in your profile settings to suggest changes.'
			);
			// The snackbar speaks its own content; announcing here as well
			// would say the refusal twice.
			registry.dispatch( noticesStore ).createNotice( 'info', refusal, {
				id: 'editor-intent-mode',
				type: 'snackbar',
				isDismissible: true,
			} );
			return;
		}

		const previousIntent = select.getEditorIntent();
		/*
		 * `getEditorMode` masks the stored preference while suggesting, so
		 * entering or leaving that intent can swap the whole canvas without
		 * `switchEditorMode` - the action that owns the mode announcement -
		 * ever being dispatched. Read the mode before the dispatch so the two
		 * can be compared after it and the swap announced; it has to be taken
		 * here, ahead of the early return below, because the dispatch is what
		 * changes the answer.
		 */
		// eslint-disable-next-line @wordpress/no-unused-vars-before-return
		const previousMode = select.getEditorMode();

		// Suggesting is chosen for the post in the editor, and holds on it
		// alone.
		dispatch( {
			type: 'SET_EDITOR_INTENT',
			intent,
			postType: select.getCurrentPostType(),
			postId: select.getCurrentPostId(),
		} );

		/*
		 * `editPost` refuses new status edits while suggesting, but a status
		 * picked in Editing and left unsaved is already staged when the intent
		 * changes, and `savePost` would write it on the next save - the
		 * workflow change this intent exists to withhold, applied without
		 * anyone choosing it here. Discard it on the way in. `undefined`
		 * removes the key from the entity's edits, restoring the saved status;
		 * the write goes straight to `core` because `editPost` would refuse it.
		 */
		if ( intent === EDITOR_INTENT_SUGGEST ) {
			const { id, type } = select.getCurrentPost() as {
				id: string | number;
				type: string;
			};
			const staged = registry
				.select( coreStore )
				.getEntityRecordEdits( 'postType', type, id );
			const discarded = SUGGEST_LOCKED_POST_FIELDS.filter(
				( key ) => staged && key in staged
			);
			if ( discarded.length ) {
				registry
					.dispatch( coreStore )
					.editEntityRecord(
						'postType',
						type,
						id,
						Object.fromEntries(
							discarded.map( ( key ) => [ key, undefined ] )
						),
						{ undoIgnore: true }
					);
			}
		}

		// Only announce an actual change of intent. Re-selecting the current
		// intent is a no-op, and because the store starts at `edit` this also
		// keeps editor boot silent: a boot-time `setEditorIntent( 'edit' )`
		// matches the default and never reaches the announcement.
		if ( previousIntent === intent ) {
			return;
		}

		const nextMode = select.getEditorMode();

		let label: string | undefined;
		if ( intent === EDITOR_INTENT_EDIT ) {
			label = __( "You're editing" );
		} else if ( intent === EDITOR_INTENT_SUGGEST ) {
			label = __( "You're suggesting" );
		}

		if ( label ) {
			/*
			 * Fold the canvas swap into the same message rather than
			 * announcing it separately, so the mode change and the editor it
			 * landed in are read out as one thing.
			 */
			let message = label;
			if ( nextMode !== previousMode ) {
				message = sprintf(
					/* translators: 1: The editing mode that was entered, e.g. "You're suggesting". 2: The editor that is now shown, e.g. "Visual editor selected". */
					__( '%1$s. %2$s' ),
					label,
					nextMode === 'visual'
						? __( 'Visual editor selected' )
						: __( 'Code editor selected' )
				);
			}

			// The snackbar is the single announcement owner: `Snackbar`
			// speaks its content politely from its own effect, so the action
			// must not also announce, which would say the mode twice and let
			// an assertive update interrupt the polite one.
			//
			// Reuse the same notice id across mode changes so rapid keyboard
			// cycling doesn't pile up multiple snackbars — the new notice
			// replaces the old one.
			registry.dispatch( noticesStore ).createNotice( 'info', message, {
				id: 'editor-intent-mode',
				type: 'snackbar',
				isDismissible: true,
			} );
		}
	};
