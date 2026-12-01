type WindowWithActiveX = Window & {
	ActiveXObject?: new ( type: string ) => unknown;
};

/**
 * Uses a combination of user agent matching and feature detection to determine whether
 * the current browser supports rendering PDFs inline.
 *
 * @return Whether or not the browser supports inline PDFs.
 */
export const browserSupportsPdfs = (): boolean => {
	// Use native feature detection if available.
	if ( window.navigator.pdfViewerEnabled ) {
		return true;
	}

	// Most mobile devices include "Mobi" in their UA.
	if ( window.navigator.userAgent.indexOf( 'Mobi' ) > -1 ) {
		return false;
	}

	// Android tablets are the notable exception.
	if ( window.navigator.userAgent.indexOf( 'Android' ) > -1 ) {
		return false;
	}

	// iPad pretends to be a Mac.
	if (
		window.navigator.userAgent.indexOf( 'Macintosh' ) > -1 &&
		window.navigator.maxTouchPoints &&
		window.navigator.maxTouchPoints > 2
	) {
		return false;
	}

	// IE only supports PDFs when there's an ActiveX object available for it.
	const win = window as WindowWithActiveX;
	if (
		!! ( win.ActiveXObject || 'ActiveXObject' in window ) &&
		! (
			createActiveXObject( 'AcroPDF.PDF' ) ||
			createActiveXObject( 'PDF.PdfCtrl' )
		)
	) {
		return false;
	}

	return true;
};

/**
 * Helper function for creating ActiveX objects, catching any errors that are thrown
 * when it's generated.
 *
 * @param type The name of the ActiveX object to create.
 * @return The generated ActiveXObject, or undefined if it failed.
 */
const createActiveXObject = ( type: string ): unknown => {
	let ax: unknown;
	try {
		const ActiveX = ( window as WindowWithActiveX ).ActiveXObject;
		ax = ActiveX ? new ActiveX( type ) : undefined;
	} catch {
		ax = undefined;
	}
	return ax;
};
