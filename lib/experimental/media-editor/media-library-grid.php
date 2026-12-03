<?php
/**
 * Opens the media editor from the Media Library grid.
 *
 * The grid never links to the edit screen, so the `get_edit_post_link`
 * filter in load.php does not reach it. Instead, this loads the media editor
 * on the grid screen and has the grid open it as a modal, in place, where it
 * used to open the attachment details modal.
 *
 * @package gutenberg
 */

/**
 * Declares the script modules of the attachment fields as dependencies of a
 * script.
 *
 * The fields of an attachment come from the server in two parts. The data
 * comes over REST, but the JavaScript parts (`render`, `Edit`, `getValue`)
 * are in script modules, which the media editor imports by id. The import
 * map that resolves those ids is only printed for modules some enqueued
 * script depends on. The editor script gets them all in
 * _wp_add_entity_field_modules_to_editor_script(); on the grid there is no
 * editor script, so the media editor script takes the attachment ones.
 *
 * @param string $handle The script handle to add the dependencies to.
 */
function gutenberg_media_editor_add_attachment_field_modules( $handle ) {
	if ( ! function_exists( 'wp_get_registered_entity_field_modules' ) ) {
		return;
	}

	$dependencies = wp_scripts()->get_data( $handle, 'module_dependencies' );
	$dependencies = is_array( $dependencies ) ? $dependencies : array();

	$declared = array();
	foreach ( $dependencies as $dependency ) {
		$declared[] = is_array( $dependency ) ? $dependency['id'] : $dependency;
	}

	foreach ( wp_get_registered_entity_field_modules( 'postType', 'attachment' ) as $module ) {
		if ( ! in_array( $module['id'], $declared, true ) ) {
			$dependencies[] = array(
				'id'     => $module['id'],
				'import' => 'dynamic',
			);
			$declared[]     = $module['id'];
		}
	}

	// `add_data()` replaces the value, hence the merge above.
	wp_script_add_data( $handle, 'module_dependencies', $dependencies );
}

/**
 * Loads the media editor on the Media Library grid and wires the grid to it.
 *
 * In the grid, editing is not a link: activating an item fires a frame-level
 * `edit:attachment` event, which `wp.media.view.MediaFrame.Manage` turns into
 * the attachment details modal via `openEditAttachmentModal()`. No PHP hook
 * reaches that path, so the inline script overrides the method before
 * `wp-admin/js/media.js` instantiates the frame on DOM ready, and rebinds the
 * event on the frame if it already exists. That covers pointer and keyboard
 * activation as well as the grid router's `?item=<id>` routes, on load and
 * in page.
 *
 * `editLink` is only present when the user can edit the attachment. Without
 * it, the core modal is kept so the item can still be viewed. Bulk select mode
 * is unaffected: it never triggers `edit:attachment`.
 *
 * @param string $hook_suffix The current admin page.
 */
function gutenberg_media_editor_enqueue_grid_script( $hook_suffix ) {
	// `media-grid` is only enqueued by upload.php in grid mode.
	if ( 'upload.php' !== $hook_suffix || ! wp_script_is( 'media-grid', 'enqueued' ) ) {
		return;
	}

	wp_enqueue_script( 'wp-media-editor' );
	wp_enqueue_style( 'wp-media-editor' );
	gutenberg_media_editor_add_attachment_field_modules( 'wp-media-editor' );

	$script = <<<'JS'
( function () {
	var media = window.wp && wp.media;
	var Manage = media && media.view && media.view.MediaFrame && media.view.MediaFrame.Manage;
	var mediaEditor = window.wp && wp.mediaEditor;
	var data = window.wp && wp.data;
	if ( ! Manage || ! Manage.Router || ! mediaEditor || ! data ) {
		return;
	}

	var STORE = 'core/media-editor';
	var DETAILS_PANEL = 'core/details';
	var CROP_PANEL = 'core/crop';
	// Attribute set on the model when a route asks for a specific panel.
	var PANEL_ATTRIBUTE = 'mediaEditorPanel';

	mediaEditor.initializeMediaEditorModal();

	function focusItem( id ) {
		var item = document.querySelector( 'li.attachment[data-id="' + id + '"]' );
		if ( item ) {
			item.focus();
		}
	}

	// Same as `resetRoute` of the core edit-attachments frame: back to the
	// grid URL, keeping a search term.
	function resetRoute( frame ) {
		var search = frame.browserView && frame.browserView.toolbar.get( 'search' );
		var term = search ? search.$el.val() : '';
		frame.gridRouter.navigate(
			frame.gridRouter.baseUrl( term ? '?search=' + term : '' ),
			{ replace: true }
		);
	}

	function openInMediaEditor( frame, model ) {
		var library = frame.state().get( 'library' );
		var panel = model.get( PANEL_ATTRIBUTE ) || DETAILS_PANEL;
		model.unset( PANEL_ATTRIBUTE );

		data.dispatch( STORE ).openMediaEditorModal( {
			id: model.id,
			defaultPanel: panel,
			onUpdate: function ( updated ) {
				if ( updated.id === model.id ) {
					// Metadata saved, or Undo after a crop: refresh the tile.
					model.fetch();
					focusItem( model.id );
					return;
				}
				// A crop saved a new attachment. Fetch it into the library so
				// its tile shows, sorted into place, and move focus there.
				var attachment = media.attachment( updated.id );
				attachment.fetch().done( function () {
					library.add( attachment );
					focusItem( updated.id );
				} );
			},
			onClose: function () {
				resetRoute( frame );
				focusItem( model.id );
			}
		} );

		// Update the browser URL as the core modal did, except on load.
		if ( ! model.get( 'skipHistory' ) ) {
			frame.gridRouter.navigate( frame.gridRouter.baseUrl( '?item=' + model.id ) );
		}
	}

	var openEditAttachmentModal = Manage.prototype.openEditAttachmentModal;
	Manage.prototype.openEditAttachmentModal = function ( model ) {
		if ( ! model || ! model.get( 'editLink' ) ) {
			return openEditAttachmentModal.apply( this, arguments );
		}
		openInMediaEditor( this, model );
	};

	// The frame binds `edit:attachment` to the method reference it finds when
	// it is created, so an existing frame has to be rebound.
	var frame = media.frames && media.frames.browse;
	if ( frame ) {
		frame.off( 'edit:attachment' ).on( 'edit:attachment', frame.openEditAttachmentModal, frame );
	}

	var Router = Manage.Router;

	// Core's `editItem` switches the details modal to its image editor, which
	// is no longer there. Open on the Crop panel instead.
	Router.prototype.editItem = function ( query ) {
		media.attachment( query ).set( PANEL_ATTRIBUTE, CROP_PANEL );
		this.showItem( query );
	};

	// Core's `reset` closes the details modal, which is no longer there.
	// Going back in history from `?item=<id>` lands here.
	Router.prototype.reset = function () {
		data.dispatch( STORE ).closeMediaEditorModal();
	};
} )();
JS;

	wp_add_inline_script( 'wp-media-editor', $script );
}

add_action( 'admin_enqueue_scripts', 'gutenberg_media_editor_enqueue_grid_script' );
