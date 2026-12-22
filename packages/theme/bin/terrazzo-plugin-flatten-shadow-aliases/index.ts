import { type Plugin } from '@terrazzo/parser';

/**
 * Flattens shadow tokens built from other shadow tokens.
 *
 * A shadow token can list other multi-layer shadow tokens as its layers, such
 * as `[ "{wpds-shadow.edge}", "{wpds-shadow.soft.xs}" ]`. The parser resolves
 * each of them to its own array of layers, which the CSS transform can't
 * write. This plugin joins them into one flat list of layers, so the output
 * holds the literal layers, the same as a shadow written out in full.
 *
 * It also takes the flattened token off the `aliasedBy` list of the tokens it
 * was built from. The CSS plugin redeclares a token's aliases after it, with
 * that token's description, which would label the flattened token wrongly.
 */
export default function flattenShadowAliases(): Plugin {
	return {
		name: '@wordpress/terrazzo-plugin-flatten-shadow-aliases',
		async transform( { tokens } ) {
			const flattened = new Set< string >();

			for ( const token of Object.values( tokens ) ) {
				if ( token.$type !== 'shadow' ) {
					continue;
				}

				// The token's own `$value` reads from its default mode, so
				// flattening the modes flattens the token too.
				for ( const target of Object.values( token.mode ) ) {
					const layers: unknown = target?.$value;
					if (
						! target ||
						! Array.isArray( layers ) ||
						! layers.some( Array.isArray )
					) {
						continue;
					}

					target.$value = layers.flat() as typeof target.$value;
					// The layers no longer line up with the aliases they came
					// from, so write them out as values.
					delete target.partialAliasOf;
					flattened.add( token.id );
				}
			}

			for ( const token of Object.values( tokens ) ) {
				// Edit the lists in place: the token's own `aliasedBy` reads
				// from its default mode and can't be reassigned.
				for ( const target of [
					token,
					...Object.values( token.mode ),
				] ) {
					const aliasedBy = target?.aliasedBy;
					if ( ! aliasedBy ) {
						continue;
					}
					for ( let i = aliasedBy.length - 1; i >= 0; i-- ) {
						if ( flattened.has( aliasedBy[ i ] ) ) {
							aliasedBy.splice( i, 1 );
						}
					}
				}
			}
		},
	};
}
