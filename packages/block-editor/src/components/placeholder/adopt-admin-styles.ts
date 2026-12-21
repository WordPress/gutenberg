interface AdminStyles {
	styleSheets: CSSStyleSheet[];
	unreadable: Node[];
}

// Shadow roots can only adopt style sheets constructed in their own document.
const adminStylesByDocument = new WeakMap< Document, AdminStyles >();

function cloneAdminStyles( targetDocument: Document ) {
	const { CSSStyleSheet } = targetDocument.defaultView!;
	const adminStyles: AdminStyles = { styleSheets: [], unreadable: [] };

	for ( const styleSheet of document.styleSheets ) {
		try {
			const clone = new CSSStyleSheet( {
				baseURL: styleSheet.href ?? undefined,
				media: styleSheet.media,
			} );
			clone.replaceSync(
				Array.from(
					styleSheet.cssRules,
					( { cssText } ) => cssText
				).join( '' )
			);
			adminStyles.styleSheets.push( clone );
		} catch {
			// The rules of style sheets from another origin can't be read.
			adminStyles.unreadable.push( styleSheet.ownerNode! );
		}
	}

	return adminStyles;
}

/**
 * Styles a shadow root like the admin page, the document this script runs in.
 * All shadow roots in a document share the same style sheets.
 *
 * @param root Shadow root to style.
 */
export function adoptAdminStyles( root: ShadowRoot ) {
	const { ownerDocument } = root;
	let adminStyles = adminStylesByDocument.get( ownerDocument );

	if ( ! adminStyles ) {
		adminStyles = cloneAdminStyles( ownerDocument );
		adminStylesByDocument.set( ownerDocument, adminStyles );
	}

	root.adoptedStyleSheets = adminStyles.styleSheets;
	root.append(
		...adminStyles.unreadable.map( ( node ) => node.cloneNode() )
	);
}
