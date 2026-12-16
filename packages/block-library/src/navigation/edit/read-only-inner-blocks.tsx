import { Warning } from '@wordpress/block-editor';
import { useMemo, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useServerSideRender } from '@wordpress/server-side-render';
import { Spinner } from '@wordpress/ui';
import HtmlRenderer from '../../utils/html-renderer';

/**
 * Makes the menu items read-only without hiding them from assistive
 * technology, which `inert` would do. The items stay in the reading order, so
 * screen reader users can read the whole menu where it appears:
 *
 * - Links keep their `href`, so hovering one still shows where it goes, and
 *   that address is also their accessible description. They are announced as
 *   unavailable with `aria-disabled`, but stay focusable, so keyboard users
 *   can move to each item with the arrow keys and find out where it goes.
 * - The parent item of a submenu that opens on click is a button, not a link.
 *   It is made unavailable the same way, so it stays focusable too.
 * - Other buttons and form fields, such as the toggle next to a submenu's
 *   link and the Search block, are disabled.
 * - Anything else that could be focused leaves the tab order.
 *
 * @param element The element that contains the menu items.
 */
function makeReadOnly( element: Element ) {
	element
		.querySelectorAll( '[tabindex]:not(a[href])' )
		.forEach( ( focusable ) => focusable.setAttribute( 'tabindex', '-1' ) );
	element.querySelectorAll( 'a[href]' ).forEach( ( link ) => {
		link.setAttribute( 'aria-disabled', 'true' );
		link.setAttribute( 'aria-description', link.getAttribute( 'href' )! );
	} );
	element
		.querySelectorAll( 'button.wp-block-navigation-item__content' )
		.forEach( ( item ) => item.setAttribute( 'aria-disabled', 'true' ) );
	element
		.querySelectorAll(
			'button:not(.wp-block-navigation-item__content), input, select, textarea'
		)
		.forEach( ( control ) => control.setAttribute( 'disabled', '' ) );
}

/**
 * Returns the read-only menu items from the server-rendered Navigation block,
 * without the `nav` element around them. The editor already renders that
 * element as the block wrapper.
 *
 * @param rendered The server-rendered Navigation block.
 * @return The HTML of the menu items.
 */
export function getMenuItemsHtml( rendered = '' ) {
	const document = new window.DOMParser().parseFromString(
		rendered,
		'text/html'
	);
	const nav = document.body.firstElementChild;
	if ( ! nav ) {
		return '';
	}
	makeReadOnly( nav );
	return nav.innerHTML;
}

/**
 * Stops links from navigating away from the editor, forms from submitting and
 * links from being dragged into the canvas. The event still bubbles, so
 * clicking the menu selects the block.
 *
 * @param event The event.
 */
function preventDefault( event: React.SyntheticEvent ) {
	event.preventDefault();
}

interface ReadOnlyNavigationInnerBlocksProps {
	/** The attributes of the Navigation block, including the menu's `ref`. */
	attributes: Record< string, unknown >;
}

interface RenderedMenu {
	/** The menu the content was rendered for. */
	ref: unknown;
	/** The server-rendered Navigation block. */
	content?: string;
}

/**
 * Renders a preview of a Navigation Menu that the user cannot edit. The menu
 * is rendered on the server by the Navigation block itself, so the preview
 * matches the frontend. The preview can be read, including by assistive
 * technology, but its links and form fields can't be used.
 *
 * @param props            Component props.
 * @param props.attributes The attributes of the Navigation block.
 */
export default function ReadOnlyNavigationInnerBlocks( {
	attributes,
}: ReadOnlyNavigationInnerBlocksProps ) {
	const { content, status } = useServerSideRender( {
		block: 'core/navigation',
		// The editor renders the overlay itself, so only the menu items are
		// needed from the server.
		attributes: { ...attributes, overlayMenu: 'never' },
	} );

	// Keep showing the last preview while a new one loads, so changing a
	// block setting doesn't make the menu flash. The preview is kept for the
	// menu it was rendered for, so another menu's items are never shown.
	const { ref } = attributes;
	const [ rendered, setRendered ] = useState< RenderedMenu >();
	if (
		status === 'success' &&
		( rendered?.ref !== ref || rendered?.content !== content )
	) {
		setRendered( { ref, content } );
	}
	const renderedContent =
		rendered?.ref === ref ? rendered?.content : undefined;
	const html = useMemo(
		() => getMenuItemsHtml( renderedContent ),
		[ renderedContent ]
	);

	// An error replaces the preview, including one rendered earlier, which
	// could otherwise be mistaken for the current state of the menu.
	if ( status === 'error' ) {
		return (
			<Warning>
				{ __(
					'The Navigation Menu could not be shown. Try reloading the editor.'
				) }
			</Warning>
		);
	}

	if ( renderedContent === undefined ) {
		// Match the block's own loading indicator, which this one follows,
		// so the spinner stays in place. `currentColor` follows the text
		// color of the navigation instead of the admin color.
		return (
			<div className="wp-block-navigation__loading-indicator-container">
				<Spinner color="currentColor" />
			</div>
		);
	}

	return (
		<div
			className="wp-block-navigation__read-only-items"
			onClickCapture={ preventDefault }
			onAuxClickCapture={ preventDefault }
			onSubmitCapture={ preventDefault }
			onDragStartCapture={ preventDefault }
		>
			<HtmlRenderer html={ html } />
		</div>
	);
}
