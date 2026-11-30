import type { EntityField, FieldsConfig } from '../private-selectors';

/**
 * The JavaScript parts of the fields a script module provides, keyed by field
 * id: what PHP cannot serialize, such as `render`, `Edit`, or `getElements`.
 * It is the shape of the default export of a script module registered along
 * with fields on the server.
 */
type FieldsScriptParts = Record< string, Record< string, unknown > >;

type ModuleImporter = ( id: string ) => Promise< unknown >;

function importModule( id: string ) {
	return import( /* webpackIgnore: true */ /* @vite-ignore */ id );
}

/**
 * Imports the script modules of a fields config and merges their JavaScript
 * parts into the fields.
 *
 * The modules are imported in parallel, but applied in the order the server
 * lists them once all have settled, so a later module overrides an earlier
 * one no matter which finishes loading first. A module only contributes to
 * the fields the server lists for it: a module can hold fields that were
 * never registered, or were unregistered, and those must not show up.
 *
 * A module that fails to load is skipped: its fields keep their server data
 * and lose only their JavaScript parts.
 *
 * @param config   The fields config.
 * @param importer How to import a script module by id.
 * @return The fields, in the server order.
 */
export async function resolveFieldsConfig(
	config: FieldsConfig,
	importer: ModuleImporter = importModule
): Promise< EntityField[] > {
	const modules = config.script_modules ?? [];
	const results = await Promise.allSettled(
		modules.map( ( { id } ) => importer( id ) )
	);

	const partsById = new Map< string, FieldsScriptParts[ string ] >();
	results.forEach( ( result, index ) => {
		const { id: moduleId, fields: fieldIds } = modules[ index ];
		if ( result.status === 'rejected' ) {
			// eslint-disable-next-line no-console
			console.warn(
				`Could not load the script module ${ moduleId } of the fields of ${ config.kind }/${ config.name }.`,
				result.reason
			);
			return;
		}
		const parts =
			( result.value as { default?: FieldsScriptParts } )?.default ?? {};
		for ( const fieldId of fieldIds ?? [] ) {
			if ( parts[ fieldId ] ) {
				partsById.set( fieldId, {
					...partsById.get( fieldId ),
					...parts[ fieldId ],
				} );
			}
		}
	} );

	return ( config.fields ?? [] ).map(
		( field ) =>
			( {
				...field,
				...partsById.get( field.id ),
			} ) as EntityField
	);
}
