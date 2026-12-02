<?php
/**
 * Hooks the Media Library grid into the Media Editor.
 *
 * The grid never links to the edit screen, so the `get_edit_post_link`
 * filter in load.php does not reach it. This file covers the two paths it
 * uses instead: `upload.php?item=<id>` deep links, and in-page item clicks.
 *
 * @package gutenberg
 */

/**
 * Redirects Media Library grid deep links to the media editor.
 *
 * The grid's Backbone router turns `upload.php?item=<id>` (and `&mode=edit`)
 * into the attachment details modal on load. Catching those URLs here sends
 * bookmarks and reloads straight to the media editor without booting the grid
 * first. Clicks within an already-loaded grid never reach the server, so they
 * are handled by the inline script below.
 */
function gutenberg_media_editor_redirect_grid_item() {
	if ( ! isset( $_SERVER['REQUEST_METHOD'] ) || 'GET' !== strtoupper( sanitize_text_field( wp_unslash( $_SERVER['REQUEST_METHOD'] ) ) ) ) {
		return;
	}

	// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Reading the same unauthenticated query arg the grid router itself reads to decide what to open.
	// Guard against `?item[]=1`, where an array casts to int 1 without warning.
	$post_id = isset( $_GET['item'] ) && is_scalar( $_GET['item'] ) ? (int) $_GET['item'] : 0;
	// phpcs:enable WordPress.Security.NonceVerification.Recommended

	if ( ! $post_id || 'attachment' !== get_post_type( $post_id ) ) {
		return;
	}

	// Let the grid own these: it renders its own read-only or missing states.
	if ( ! current_user_can( 'edit_post', $post_id ) || 'trash' === get_post_status( $post_id ) ) {
		return;
	}

	// The media editor page requires `upload_files`, which `edit_post` does not
	// imply. See gutenberg_media_editor_redirect_classic_screen().
	if ( ! current_user_can( 'upload_files' ) ) {
		return;
	}

	wp_safe_redirect( gutenberg_media_editor_get_url( $post_id ) );
	exit;
}

add_action( 'load-upload.php', 'gutenberg_media_editor_redirect_grid_item' );

/**
 * Makes clicking a Media Library grid item open the media editor.
 *
 * In the grid, editing is not a link: activating an item fires a frame-level
 * `edit:attachment` event, which `wp.media.view.MediaFrame.Manage` turns into
 * the attachment details modal via `openEditAttachmentModal()`. No PHP hook
 * reaches that path, so this overrides the method before `wp-admin/js/media.js`
 * instantiates the frame on DOM ready. That covers pointer and keyboard
 * activation as well as the grid router's in-page `?item=<id>` navigation.
 *
 * Bulk select mode is unaffected: it never triggers `edit:attachment`.
 *
 * `editLink` is only present when the user can edit the attachment, and is
 * already the media editor URL courtesy of the `get_edit_post_link` filter
 * in load.php. Without it, the core modal is kept so the item can still be
 * viewed.
 *
 * The modal kept the grid in place, so closing it returned to the same
 * filters, loaded pages and focused item. The media editor is a full page
 * load, and wp-admin sends `Cache-Control: no-store`, so going back reloads
 * the grid from scratch. Search survives because the grid writes `?search=`
 * to its own URL. The rest is stored in sessionStorage when leaving and
 * restored on a back/forward navigation to the same URL: the type and date
 * filters are seeded into the first query so the dropdowns reflect them, then
 * pages are loaded until the item the user left from is present, and it is
 * scrolled into view and focused, as the modal did on close.
 *
 * @param string $hook_suffix The current admin page.
 */
function gutenberg_media_editor_enqueue_grid_script( $hook_suffix ) {
	// `media-grid` is only enqueued by upload.php in grid mode.
	if ( 'upload.php' !== $hook_suffix || ! wp_script_is( 'media-grid', 'enqueued' ) ) {
		return;
	}

	$script = <<<'JS'
( function () {
	var media = window.wp && wp.media;
	var Manage = media && media.view && media.view.MediaFrame && media.view.MediaFrame.Manage;
	if ( ! Manage ) {
		return;
	}

	var STORAGE_KEY = 'gutenbergMediaEditorGridReturn';
	// Filters the grid keeps only in memory. Search is in the URL already.
	var FILTER_PROPS = [ 'type', 'year', 'monthnum' ];

	function saveReturnState( frame, model ) {
		var library = frame.state().get( 'library' );
		var props = library.props.toJSON();
		var state = {
			href: window.location.href,
			id: model.id,
			count: library.length,
			props: {}
		};
		FILTER_PROPS.forEach( function ( key ) {
			if ( props[ key ] ) {
				state.props[ key ] = props[ key ];
			}
		} );
		try {
			window.sessionStorage.setItem( STORAGE_KEY, JSON.stringify( state ) );
		} catch ( error ) {}
	}

	// Returns the stored state only for a back/forward navigation to the URL
	// it was saved from, and removes it either way so it cannot apply later.
	function readReturnState() {
		var raw, state, navigation;
		try {
			raw = window.sessionStorage.getItem( STORAGE_KEY );
			if ( raw ) {
				window.sessionStorage.removeItem( STORAGE_KEY );
			}
		} catch ( error ) {
			return null;
		}
		if ( ! raw ) {
			return null;
		}
		navigation = window.performance && performance.getEntriesByType && performance.getEntriesByType( 'navigation' )[ 0 ];
		if ( ! navigation || 'back_forward' !== navigation.type ) {
			return null;
		}
		try {
			state = JSON.parse( raw );
		} catch ( error ) {
			return null;
		}
		return state && state.href === window.location.href ? state : null;
	}

	function restorePosition( library, state ) {
		var item;
		if ( library.length < state.count && library.hasMore() ) {
			library.more().done( function () {
				restorePosition( library, state );
			} );
			return;
		}
		item = document.querySelector( 'li.attachment[data-id="' + state.id + '"]' );
		if ( item ) {
			item.scrollIntoView( { block: 'center' } );
			item.focus();
		}
	}

	var returnState = readReturnState();

	var openEditAttachmentModal = Manage.prototype.openEditAttachmentModal;
	Manage.prototype.openEditAttachmentModal = function ( model ) {
		var editLink = model && model.get( 'editLink' );
		if ( ! editLink ) {
			return openEditAttachmentModal.apply( this, arguments );
		}
		saveReturnState( this, model );
		window.location.assign( editLink );
	};

	if ( ! returnState ) {
		return;
	}

	// The library options become the first query, so seeding the filters here
	// avoids a second fetch and lets the filter dropdowns pick them up.
	var createStates = Manage.prototype.createStates;
	Manage.prototype.createStates = function () {
		this.options.library = _.extend( {}, this.options.library, returnState.props );
		return createStates.apply( this, arguments );
	};

	// The browser view's deferred resolves after the first page has loaded.
	var bindDeferred = Manage.prototype.bindDeferred;
	Manage.prototype.bindDeferred = function () {
		var frame = this;
		bindDeferred.apply( this, arguments );
		if ( this.browserView.dfd ) {
			this.browserView.dfd.done( function () {
				restorePosition( frame.state().get( 'library' ), returnState );
			} );
		}
	};
} )();
JS;

	wp_add_inline_script( 'media-grid', $script );
}

add_action( 'admin_enqueue_scripts', 'gutenberg_media_editor_enqueue_grid_script' );
