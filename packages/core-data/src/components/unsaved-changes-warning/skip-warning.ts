let isSkipped = false;

/**
 * Skips the next unsaved changes warning, for a user who has already chosen
 * to leave without saving.
 */
export function skipNextUnsavedChangesWarning() {
	isSkipped = true;
}

/**
 * Whether to skip the unsaved changes warning for the page unload in progress.
 *
 * @return Whether to skip the warning.
 */
export function isUnsavedChangesWarningSkipped() {
	if ( isSkipped ) {
		// Reset once every `beforeunload` listener has run, so that the
		// warning is back if something else cancels the navigation.
		setTimeout( () => {
			isSkipped = false;
		} );
	}
	return isSkipped;
}
