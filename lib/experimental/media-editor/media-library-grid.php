<?php
/**
 * Opens the media editor from the Media Library grid.
 *
 * The grid never links to the edit screen, so the `get_edit_post_link`
 * filter in load.php does not reach it. Instead, this has the grid open the
 * media editor as a modal, in place, where it used to open the attachment
 * details modal.
 *
 * The media editor script and its dependencies are heavy compared to the
 * grid, so they are not enqueued. The page gets a small stub that loads them
 * on first use instead: on the first hover or focus of an attachment, or on
 * the first open, whichever comes first.
 *
 * @package gutenberg
 */

/**
 * Declares script modules as dependencies of a script.
 *
 * The import map that resolves module ids is only printed for modules some
 * enqueued script depends on. The media editor imports modules of its own,
 * and the JavaScript parts of the attachment fields (`render`, `Edit`,
 * `getValue`) are in script modules it imports by id, see
 * _wp_add_entity_field_modules_to_editor_script() for the editor's version.
 * Declaring them on the stub puts them in the import map without enqueueing
 * the media editor script.
 *
 * @param string   $handle     The script handle to add the dependencies to.
 * @param string[] $module_ids The script module ids.
 */
function gutenberg_media_editor_add_module_dependencies( $handle, $module_ids ) {
	$dependencies = wp_scripts()->get_data( $handle, 'module_dependencies' );
	$dependencies = is_array( $dependencies ) ? $dependencies : array();

	$declared = array();
	foreach ( $dependencies as $dependency ) {
		$declared[] = is_array( $dependency ) ? $dependency['id'] : $dependency;
	}

	foreach ( $module_ids as $module_id ) {
		if ( ! in_array( $module_id, $declared, true ) ) {
			$dependencies[] = array(
				'id'     => $module_id,
				'import' => 'dynamic',
			);
			$declared[]     = $module_id;
		}
	}

	// `add_data()` replaces the value, hence the merge above.
	wp_script_add_data( $handle, 'module_dependencies', $dependencies );
}

/**
 * Returns the ids of the script modules the media editor needs on a page.
 *
 * @return string[] The module ids.
 */
function gutenberg_media_editor_get_module_ids() {
	$module_ids = array();

	$own = wp_scripts()->get_data( 'wp-media-editor', 'module_dependencies' );
	foreach ( is_array( $own ) ? $own : array() as $dependency ) {
		$module_ids[] = is_array( $dependency ) ? $dependency['id'] : $dependency;
	}

	if ( function_exists( 'wp_get_registered_entity_field_modules' ) ) {
		foreach ( wp_get_registered_entity_field_modules( 'postType', 'attachment' ) as $module ) {
			$module_ids[] = $module['id'];
		}
	}

	return array_values( array_unique( $module_ids ) );
}

/**
 * Sets up the Media Library grid to open the media editor.
 *
 * A stub handle without a file stands in for the media editor script. It
 * carries the module dependencies for the import map, and hooks the footer
 * print below. The media editor itself is printed into the page as data, see
 * gutenberg_media_editor_print_grid_script().
 *
 * @param string $hook_suffix The current admin page.
 */
function gutenberg_media_editor_enqueue_grid_script( $hook_suffix ) {
	// `media-grid` is only enqueued by upload.php in grid mode.
	if ( 'upload.php' !== $hook_suffix || ! wp_script_is( 'media-grid', 'enqueued' ) ) {
		return;
	}

	wp_register_script( 'gutenberg-media-editor-grid', false, array( 'media-grid' ), false, true );
	wp_enqueue_script( 'gutenberg-media-editor-grid' );
	gutenberg_media_editor_add_module_dependencies( 'gutenberg-media-editor-grid', gutenberg_media_editor_get_module_ids() );

	if ( wp_style_is( 'media-views', 'enqueued' ) ) {
		wp_add_inline_style( 'media-views', '.attachments .attachment[aria-busy="true"] { cursor: progress; }' );
	}

	add_action( 'admin_print_footer_scripts', 'gutenberg_media_editor_print_grid_script', 20 );
}

/**
 * Prints the grid script, with the media editor's scripts and styles as data.
 *
 * Runs after WordPress has printed the page's own scripts, so dependency
 * resolution skips what the grid already loaded (jQuery, Backbone, the media
 * views) and only the media editor and its missing dependencies remain. Those
 * are rendered the way WordPress prints them, inline scripts, translations and
 * localized data included, and captured as HTML for the stub to insert into
 * the page on first use.
 *
 * In the grid, editing is not a link: activating an item fires a frame-level
 * `edit:attachment` event, which `wp.media.view.MediaFrame.Manage` turns into
 * the attachment details modal via `openEditAttachmentModal()`. No PHP hook
 * reaches that path, so the stub overrides the method before
 * `wp-admin/js/media.js` instantiates the frame on DOM ready, and rebinds the
 * event on the frame if it already exists. That covers pointer and keyboard
 * activation as well as the grid router's `?item=<id>` routes, on load and
 * in page.
 *
 * `editLink` is only present when the user can edit the attachment. Without
 * it, the core modal is kept so the item can still be viewed. Bulk select mode
 * is unaffected: it never triggers `edit:attachment`. If the media editor
 * fails to load, the core modal opens as well.
 */
function gutenberg_media_editor_print_grid_script() {
	ob_start();
	wp_styles()->do_items( array( 'wp-media-editor' ) );
	$styles = ob_get_clean();

	ob_start();
	wp_scripts()->do_items( array( 'wp-media-editor' ) );
	$scripts = ob_get_clean();

	$assets = wp_json_encode(
		array(
			'styles'  => $styles,
			'scripts' => $scripts,
		),
		JSON_HEX_TAG | JSON_UNESCAPED_SLASHES
	);
	if ( ! $assets ) {
		return;
	}

	$script = <<<'JS'
( function ( assets ) {
	var media = window.wp && wp.media;
	var Manage = media && media.view && media.view.MediaFrame && media.view.MediaFrame.Manage;
	if ( ! Manage || ! Manage.Router || ! assets ) {
		return;
	}

	var STORE = 'core/media-editor';
	var DETAILS_PANEL = 'core/details';
	var CROP_PANEL = 'core/crop';
	// Attribute set on the model when a route asks for a specific panel.
	var PANEL_ATTRIBUTE = 'mediaEditorPanel';
	var ITEM_SELECTOR = '.attachments .attachment';

	var loading = null;

	// Inserts the captured HTML into the page. Styles are copied as they are.
	// Scripts have to be created anew, since parsed script elements never run,
	// and in order: an external script runs when it loads, in document order
	// thanks to `async = false`, while an inline script runs as soon as it is
	// appended, so it waits for the external scripts before it.
	function insertAssets() {
		var parser = new DOMParser();
		var head = document.head;

		var styles = parser.parseFromString( assets.styles, 'text/html' );
		Array.prototype.forEach.call( styles.querySelectorAll( 'link, style' ), function ( node ) {
			head.appendChild( document.importNode( node, true ) );
		} );

		var scripts = parser.parseFromString( assets.scripts, 'text/html' ).querySelectorAll( 'script' );
		var external = [];
		var failed = false;

		function append( index ) {
			if ( index >= scripts.length ) {
				return Promise.all( external ).then( function () {
					if ( failed ) {
						throw new Error( 'Could not load the media editor.' );
					}
				} );
			}
			var node = scripts[ index ];
			var element = document.createElement( 'script' );
			Array.prototype.forEach.call( node.attributes, function ( attribute ) {
				element.setAttribute( attribute.name, attribute.value );
			} );
			if ( node.src ) {
				element.async = false;
				external.push(
					new Promise( function ( resolve ) {
						element.onload = resolve;
						element.onerror = function () {
							failed = true;
							resolve();
						};
					} )
				);
				document.body.appendChild( element );
				return append( index + 1 );
			}
			element.text = node.text;
			return Promise.all( external ).then( function () {
				external = [];
				document.body.appendChild( element );
				return append( index + 1 );
			} );
		}

		return append( 0 );
	}

	function loadMediaEditor() {
		if ( ! loading ) {
			loading = insertAssets().then( function () {
				if ( ! window.wp.mediaEditor || ! window.wp.data ) {
					throw new Error( 'Could not load the media editor.' );
				}
				wp.mediaEditor.initializeMediaEditorModal();
			} );
		}
		return loading;
	}

	// Start loading on the first sign of interest in an item the user can
	// edit, so the first open usually finds the media editor ready. Items
	// without `editLink` open the core modal, which needs nothing.
	function prefetch( event ) {
		var item = event.target.closest && event.target.closest( ITEM_SELECTOR );
		if ( ! item || ! media.attachment( item.getAttribute( 'data-id' ) ).get( 'editLink' ) ) {
			return;
		}
		document.removeEventListener( 'pointerover', prefetch );
		document.removeEventListener( 'focusin', prefetch );
		loadMediaEditor().catch( function () {} );
	}
	document.addEventListener( 'pointerover', prefetch );
	document.addEventListener( 'focusin', prefetch );

	function getItem( id ) {
		return document.querySelector( 'li.attachment[data-id="' + id + '"]' );
	}

	function focusItem( id ) {
		var item = getItem( id );
		if ( item ) {
			item.focus();
		}
	}

	function setBusy( id, busy ) {
		var item = getItem( id );
		if ( item ) {
			if ( busy ) {
				item.setAttribute( 'aria-busy', 'true' );
			} else {
				item.removeAttribute( 'aria-busy' );
			}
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

		wp.data.dispatch( STORE ).openMediaEditorModal( {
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
		var frame = this;
		var args = arguments;
		if ( ! model || ! model.get( 'editLink' ) ) {
			return openEditAttachmentModal.apply( frame, args );
		}
		setBusy( model.id, true );
		loadMediaEditor().then(
			function () {
				setBusy( model.id, false );
				openInMediaEditor( frame, model );
			},
			function () {
				setBusy( model.id, false );
				openEditAttachmentModal.apply( frame, args );
			}
		);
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
	// Going back in history from `?item=<id>` lands here. Nothing is open
	// unless the media editor has loaded.
	Router.prototype.reset = function () {
		if ( window.wp.data ) {
			wp.data.dispatch( STORE ).closeMediaEditorModal();
		}
	};
} )( __MEDIA_EDITOR_ASSETS__ );
JS;

	wp_print_inline_script_tag( str_replace( '__MEDIA_EDITOR_ASSETS__', $assets, $script ) );
}

add_action( 'admin_enqueue_scripts', 'gutenberg_media_editor_enqueue_grid_script' );
