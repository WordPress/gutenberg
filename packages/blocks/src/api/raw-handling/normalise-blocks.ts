import { isEmpty, isPhrasingContent } from '@wordpress/dom';

export default function normaliseBlocks(
	HTML: string,
	options: Record< string, unknown > = {}
): string {
	const decuDoc = document.implementation.createHTMLDocument( '' );
	const accuDoc = document.implementation.createHTMLDocument( '' );

	const decu = decuDoc.body;
	const accu = accuDoc.body;

	decu.innerHTML = HTML;

	// Inline content may only join the paragraph created here last. A paragraph
	// from the source has ended, so what follows it was not on the same line.
	let wrapper: Element | null = null;
	const getWrapper = () => {
		if ( ! wrapper || accu.lastChild !== wrapper ) {
			wrapper = accu.appendChild( accuDoc.createElement( 'P' ) );
		}
		return wrapper;
	};

	while ( decu.firstChild ) {
		const node = decu.firstChild;

		// Text nodes: wrap in a paragraph, or append to previous.
		if ( node.nodeType === node.TEXT_NODE ) {
			if ( isEmpty( node as Element ) ) {
				decu.removeChild( node );
			} else {
				getWrapper().appendChild( node );
			}
			// Element nodes.
		} else if ( node.nodeType === node.ELEMENT_NODE ) {
			// BR nodes: create a new paragraph on double, or append to previous.
			if ( node.nodeName === 'BR' ) {
				if ( node.nextSibling && node.nextSibling.nodeName === 'BR' ) {
					wrapper = accu.appendChild( accuDoc.createElement( 'P' ) );
					decu.removeChild( node.nextSibling );
				}

				// Don't append to an empty paragraph.
				if (
					wrapper &&
					accu.lastChild === wrapper &&
					wrapper.hasChildNodes()
				) {
					wrapper.appendChild( node );
				} else {
					decu.removeChild( node );
				}
			} else if ( node.nodeName === 'P' ) {
				// Only append non-empty paragraph nodes.
				if ( isEmpty( node as Element ) && ! options.raw ) {
					decu.removeChild( node );
				} else {
					accu.appendChild( node );
				}
			} else if ( isPhrasingContent( node as Element ) ) {
				getWrapper().appendChild( node );
			} else {
				accu.appendChild( node );
			}
		} else {
			decu.removeChild( node );
		}
	}

	return accu.innerHTML;
}
