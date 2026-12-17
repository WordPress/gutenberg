/*
 * Some of the rail's views reuse parts of a route's screen, such as a list's
 * management drawer. A content module only exports its stage, so the parts
 * travel with it, as properties of the stage.
 */
const stages = new Map< string, Promise< Record< string, any > > >();

/**
 * Starts loading a route's content module, once, and gives its stage.
 *
 * @param module The route's content module, such as
 *               `wp/routes/identity/content`.
 * @return The module's stage, once loaded.
 */
export function loadRouteStage( module: string ) {
	if ( ! stages.has( module ) ) {
		stages.set(
			module,
			// The module id is a variable, so the bundler leaves the import to
			// the page's import map, the way boot loads route modules.
			import( /* webpackIgnore: true */ module ).then(
				( loaded ) => loaded.stage
			)
		);
	}
	return stages.get( module )!;
}
