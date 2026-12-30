import { speak } from '@wordpress/a11y';
import { createRoot, flushSync, renderToString } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, backup } from '@wordpress/icons';
import { GridVersions } from './components/grid-versions';
import { getEditCountLabel } from './utils';
import type {
	AttachmentCollection,
	AttachmentModel,
	AttachmentView,
	EditAttachmentsFrame,
	ImageVersion,
} from './types';

const roots = new WeakMap< object, ReturnType< typeof createRoot > >();

function getVersions( model?: AttachmentModel ): ImageVersion[] {
	return model?.get( 'imageVersions' ) ?? [];
}

/**
 * Wraps a method of a Backbone class so that a callback runs after it.
 *
 * @param prototype Prototype of the class.
 * @param method    Name of the method.
 * @param callback  Called with the instance once the method has run.
 */
function runAfter(
	prototype: Record< string, any >,
	method: string,
	callback: ( instance: any ) => void
) {
	const original = prototype[ method ];
	prototype[ method ] = function ( ...args: unknown[] ) {
		const result = original.apply( this, args );
		callback( this );
		return result;
	};
}

/**
 * Loads an attachment unless its data is already there.
 *
 * @param media WordPress's `wp.media`.
 * @param id    Attachment ID.
 */
async function loadAttachment(
	media: any,
	id: number
): Promise< AttachmentModel > {
	const model: AttachmentModel = media.attachment( id );
	if ( ! model.get( 'url' ) ) {
		await model.fetch();
	}
	return model;
}

/**
 * Gives every loaded version of an image the same, updated list of versions.
 *
 * @param media    WordPress's `wp.media`.
 * @param ids      IDs of the versions to update.
 * @param versions The updated versions.
 */
function shareVersions( media: any, ids: number[], versions: ImageVersion[] ) {
	ids.forEach( ( id ) => {
		media.model.Attachments.all
			.get( id )
			?.set( { imageVersions: versions } );
	} );
}

/**
 * Makes one version stand for the image in the grid.
 *
 * @param library Attachments shown in the grid.
 * @param ids     IDs of every version of the image.
 * @param model   The version to show.
 */
function showInGrid(
	library: AttachmentCollection,
	ids: number[],
	model: AttachmentModel
) {
	// The grid mirrors a query, and removing from one leaves it in the other.
	for ( const collection of [ library.mirroring, library ] ) {
		if ( ! collection ) {
			continue;
		}
		const others = ids
			.filter( ( id ) => id !== model.id )
			.map( ( id ) => collection.get( id ) )
			.filter( ( other ) => other !== undefined );
		collection.remove( others );
		collection.add( model );
	}
}

/**
 * Shows a version in the open Attachment details.
 *
 * @param frame Attachment details frame.
 * @param model Version to show.
 */
function showInDetails( frame: EditAttachmentsFrame, model: AttachmentModel ) {
	frame.trigger( 'refresh', model );

	// Refreshing replaces the content, along with the button that had focus.
	window.requestAnimationFrame( () => {
		frame.el
			.querySelector< HTMLElement >( `[data-version-id="${ model.id }"]` )
			?.focus();
	} );
}

function addBadge( view: AttachmentView ) {
	const versions = getVersions( view.model );
	view.el.removeAttribute( 'aria-describedby' );
	if ( versions.length < 2 ) {
		return;
	}

	const badge = document.createElement( 'span' );
	badge.className = 'media-library-versions-badge';
	badge.innerHTML = renderToString( <Icon icon={ backup } size={ 18 } /> );
	badge.append( getEditCountLabel( versions ) );
	view.el.querySelector( '.attachment-preview' )?.append( badge );

	// The item is a checkbox named after the image, so its content isn't read
	// out. The grid also prints that name, which rules out adding to it.
	badge.id = `media-library-versions-badge-${ view.model.id }`;
	view.el.setAttribute( 'aria-describedby', badge.id );
}

function addVersionsToDetails( media: any, view: AttachmentView ) {
	roots.get( view )?.unmount();
	roots.delete( view );

	const { model, controller: frame, el } = view;
	const versions = getVersions( model );
	const selected = versions.find( ( { id } ) => id === model.id );
	const actions = el.querySelector( '.attachment-actions' );
	if ( ! selected || ! actions ) {
		return;
	}

	const ids = versions.map( ( { id } ) => id );

	const row = document.createElement( 'div' );
	const rowLabel = document.createElement( 'strong' );
	rowLabel.textContent = __( 'Version:' );
	row.append(
		rowLabel,
		' ',
		selected.isCurrent
			? sprintf(
					/* translators: %s: Version name, for example "Edit 2" or "Original". */
					__( '%s (current)' ),
					selected.label
				)
			: selected.label
	);
	el.querySelector( '.details .filename' )?.before( row );

	const deleteButton = el.querySelector( '.actions .delete-attachment' );
	if ( deleteButton ) {
		deleteButton.textContent = __( 'Delete this version permanently' );
	}
	const trashButton = el.querySelector( '.actions .trash-attachment' );
	if ( trashButton ) {
		trashButton.textContent = __( 'Move this version to Trash' );
	}

	const actionsElement = document.createElement( 'span' );
	actionsElement.className = 'media-library-versions-actions';
	actions.prepend( actionsElement );

	const container = document.createElement( 'div' );
	actions.after( container );
	el.querySelector( '.attachment-media-view' )?.classList.add(
		'has-image-versions'
	);

	const root = createRoot( container );
	roots.set( view, root );
	// Rendered at once, so that showInDetails() finds the version to focus.
	flushSync( () =>
		root.render(
			<GridVersions
				versions={ versions }
				selectedId={ model.id }
				actionsElement={ actionsElement }
				onSelect={ async ( id ) => {
					const version = await loadAttachment( media, id );
					showInDetails( frame, version );
					speak(
						sprintf(
							/* translators: %s: Version name, for example "Edit 2" or "Original". */
							__( 'Showing version: %s' ),
							versions.find( ( item ) => item.id === id )
								?.label ?? ''
						)
					);
				} }
				onCurrentChange={ ( newVersions ) => {
					shareVersions( media, ids, newVersions );
					showInGrid( frame.library, ids, model );
					showInDetails( frame, model );
					speak( __( 'Current version updated.' ) );
				} }
			/>
		)
	);
}

/**
 * Puts the next version in the grid after one is deleted.
 *
 * @param media   WordPress's `wp.media`.
 * @param deleted The deleted attachment.
 */
async function replaceDeletedVersion( media: any, deleted: AttachmentModel ) {
	const ids = getVersions( deleted )
		.map( ( { id } ) => id )
		.filter( ( id ) => id !== deleted.id );
	const library: AttachmentCollection | undefined = media.frames.browse
		?.state()
		.get( 'library' );
	if ( ! ids.length || ! library ) {
		return;
	}

	try {
		const remaining: AttachmentModel = media.attachment( ids[ 0 ] );
		await remaining.fetch();

		const versions = getVersions( remaining );
		shareVersions( media, ids, versions );

		const currentId =
			versions.find( ( { isCurrent } ) => isCurrent )?.id ?? ids[ 0 ];
		showInGrid( library, ids, await loadAttachment( media, currentId ) );
	} catch {
		// The other versions were deleted too, so there is nothing to show.
	}
}

/**
 * Adds versions to the Media Library grid.
 *
 * @param media WordPress's `wp.media`.
 */
export function initializeGrid( media: any ) {
	const { Query, Attachments } = media.model;
	const { Library, Details } = media.view.Attachment;
	const { EditAttachments } = media.view.MediaFrame;

	// Ask for grouped versions. This is sent next to the query rather than in
	// it, because a query with arguments core doesn't know stops showing new
	// uploads.
	const { sync } = Query.prototype;
	Query.prototype.sync = function (
		method: string,
		model: unknown,
		options: { data?: object } = {}
	) {
		if ( method === 'read' ) {
			options.data = { ...options.data, group_image_versions: 1 };
		}
		return sync.call( this, method, model, options );
	};

	runAfter( Library.prototype, 'render', addBadge );

	runAfter( Details.TwoColumn.prototype, 'render', ( view ) =>
		addVersionsToDetails( media, view )
	);
	runAfter( Details.TwoColumn.prototype, 'dispose', ( view ) => {
		roots.get( view )?.unmount();
		roots.delete( view );
	} );

	const findInLibrary = ( frame: EditAttachmentsFrame ) => {
		const ids = getVersions( frame.model ).map( ( { id } ) => id );
		return frame.library.findIndex( ( { id } ) => ids.includes( id ) );
	};

	// A version other than the current one isn't in the grid. Previous and next
	// then start from the version that is.
	const { getCurrentIndex } = EditAttachments.prototype;
	EditAttachments.prototype.getCurrentIndex = function () {
		const index = getCurrentIndex.call( this );
		return index === -1 ? findInLibrary( this ) : index;
	};

	// Closing returns focus to the item in the grid, for the same reason.
	runAfter(
		EditAttachments.prototype,
		'createModal',
		( frame: EditAttachmentsFrame ) => {
			frame.modal?.on( 'close', () => {
				const ids = getVersions( frame.model ).map( ( { id } ) => id );
				const item = ids
					.map( ( id ) =>
						document.querySelector< HTMLElement >(
							`li.attachment[data-id="${ id }"]`
						)
					)
					.find( ( element ) => element );
				item?.focus();
			} );
		}
	);

	Attachments.all.on( 'destroy', ( model: AttachmentModel ) =>
		replaceDeletedVersion( media, model )
	);
}
