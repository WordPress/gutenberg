import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Node, Project } from 'ts-morph';

const name = '@wordpress/dependency-extraction-webpack-plugin';
/**
 * Retrieves the list of dependencies to bundle from the dependency-extraction-webpack-plugin package.
 *
 */
export function getDepsToBundle() {
	const directory = fileURLToPath(
		new URL(
			'../../../packages/dependency-extraction-webpack-plugin/',
			import.meta.url
		)
	);
	const source = new Project( {
		skipFileDependencyResolution: true,
	} ).addSourceFileAtPath( join( directory, 'lib', 'util.js' ) );
	const list = source
		.getVariableDeclaration( 'BUNDLED_PACKAGES' )
		?.getInitializer();
	if (
		! Node.isArrayLiteralExpression( list ) ||
		! list.getElements().length
	) {
		throw new Error(
			`Could not read the bundled package list from ${ name } in the checkout.`
		);
	}

	const bundledRequests = new Set< string >();
	for ( const element of list.getElements() ) {
		const request = Node.isStringLiteral( element )
			? element.getLiteralValue()
			: '';
		if ( ! request ) {
			throw new Error(
				`Unsupported bundled package entry in ${ name } in the checkout.`
			);
		}
		bundledRequests.add( request );
	}

	return bundledRequests;
}
