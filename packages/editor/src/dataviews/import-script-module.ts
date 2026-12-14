/**
 * Imports a script module registered on the server, by its id.
 *
 * The id is a bare specifier, such as `@wordpress/core-fields/page`, that only
 * the page's import map can resolve. A browser accepts an import map only
 * before the first module load or preload starts (Firefox enforces it, with
 * "Import maps are not allowed after a module load or preload has started"),
 * and then ignores it for good: the specifier, and the bare imports of every
 * module, no longer resolve, and nothing can be added later. The page cannot
 * recover, so when an import fails the cause is looked for, to report it
 * instead of the generic "bare specifier" error.
 *
 * @param id The id of the script module.
 * @return The module namespace.
 */
export function importScriptModule( id: string ): Promise< unknown > {
	return import( /* webpackIgnore: true */ /* @vite-ignore */ id ).catch(
		( error: unknown ) => {
			const blocker = findModuleBeforeImportMap();
			if ( ! blocker ) {
				throw error;
			}
			throw new Error(
				`The script module ${ id } could not be resolved because the page's import map is ignored by the browser: ${ describe(
					blocker
				) } loads before it. Move that script after the import map, or remove it.`,
				{ cause: error }
			);
		}
	);
}

/**
 * Finds the first script module, or module preload, that comes before the
 * import map in the document, which makes browsers ignore the import map.
 *
 * @return The element, or undefined when there is none.
 */
function findModuleBeforeImportMap(): Element | undefined {
	const importMap = document.querySelector( 'script[type="importmap"]' );
	if ( ! importMap ) {
		return undefined;
	}
	return Array.from(
		document.querySelectorAll(
			'script[type="module"], link[rel="modulepreload"]'
		)
	).find(
		( element ) =>
			// eslint-disable-next-line no-bitwise
			importMap.compareDocumentPosition( element ) &
			Node.DOCUMENT_POSITION_PRECEDING
	);
}

function describe( element: Element ): string {
	const source =
		element.getAttribute( 'src' ) ?? element.getAttribute( 'href' );
	if ( source ) {
		return `\`${ source }\``;
	}
	return element.id
		? `the inline script module \`#${ element.id }\``
		: 'an inline script module';
}
