/**
 * The style sheets that the shadow roots in a document share. A shadow root can
 * only adopt style sheets that were constructed in its own document.
 */
const sharedStyleSheets = new WeakMap<
	Document,
	Map< string, Promise< CSSStyleSheet[] > >
>();

function parseStyles( ownerDocument: Document, html: string ) {
	const container = ownerDocument.createElement( 'div' );
	container.innerHTML = html;
	return Array.from(
		container.querySelectorAll< HTMLLinkElement | HTMLStyleElement >(
			'link, style'
		)
	);
}

async function constructStyleSheet(
	element: HTMLLinkElement | HTMLStyleElement
) {
	const { CSSStyleSheet } = element.ownerDocument.defaultView!;

	if ( ! ( 'href' in element ) ) {
		return new CSSStyleSheet().replace( element.textContent );
	}

	const { href, media } = element;
	const response = await window.fetch( href );

	if ( ! response.ok ) {
		throw new Error( response.statusText );
	}

	return new CSSStyleSheet( { baseURL: href, media } ).replace(
		await response.text()
	);
}

function getSharedStyleSheets( ownerDocument: Document, html: string ) {
	let styleSheets = sharedStyleSheets.get( ownerDocument );

	if ( ! styleSheets ) {
		styleSheets = new Map();
		sharedStyleSheets.set( ownerDocument, styleSheets );
	}

	let promise = styleSheets.get( html );

	if ( ! promise ) {
		promise = Promise.all(
			parseStyles( ownerDocument, html ).map( constructStyleSheet )
		);
		styleSheets.set( html, promise );
	}

	return promise;
}

/**
 * Adds the UI styles to a shadow root.
 *
 * @param root Shadow root to style.
 * @param html The `link` and `style` elements with the styles.
 * @return Promise that resolves when the styles apply.
 */
export async function addUIStyles( root: ShadowRoot, html: string ) {
	const { ownerDocument } = root;

	try {
		const styleSheets = await getSharedStyleSheets( ownerDocument, html );
		// Component styles, which may be there already, override these.
		root.adoptedStyleSheets = [
			...styleSheets,
			...root.adoptedStyleSheets,
		];
	} catch {
		// Styles from another origin can load in a link, but not be read.
		const elements = parseStyles( ownerDocument, html );
		const loaded = elements
			.filter( ( element ) => 'href' in element )
			.map(
				( link ) =>
					new Promise( ( resolve ) => {
						link.addEventListener( 'load', resolve );
						link.addEventListener( 'error', resolve );
					} )
			);
		root.prepend( ...elements );
		await Promise.all( loaded );
	}
}
