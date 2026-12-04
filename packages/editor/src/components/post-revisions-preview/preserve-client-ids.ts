import { diffArrays } from 'diff';

export interface PreservedBlock {
	name: string;
	clientId: string;
	innerBlocks?: PreservedBlock[];
}

/**
 * Preserves clientIds from previously rendered blocks to prevent flashing.
 * Uses LCS algorithm to match blocks by name.
 *
 * This compares the newly parsed blocks against the last rendered blocks
 * to maintain React key stability.
 *
 * @param newBlocks  Newly parsed blocks with fresh clientIds.
 * @param prevBlocks Previously rendered blocks with stable clientIds.
 * @return Blocks with preserved clientIds where possible.
 */
export function preserveClientIds< T extends PreservedBlock >(
	newBlocks: T[],
	prevBlocks: T[]
): T[] {
	if ( ! prevBlocks?.length || ! newBlocks?.length ) {
		return newBlocks;
	}

	// Create signatures for LCS matching using block name.
	const newSigs = newBlocks.map( ( block ) => block.name );
	const prevSigs = prevBlocks.map( ( block ) => block.name );

	const diffResult = diffArrays( prevSigs, newSigs );

	let newIndex = 0;
	let prevIndex = 0;
	const result: T[] = [];

	for ( const chunk of diffResult ) {
		if ( chunk.removed ) {
			// Blocks only in prev render - skip them.
			prevIndex += chunk.count!;
		} else if ( chunk.added ) {
			// Blocks only in new render - keep new clientIds.
			for ( let i = 0; i < chunk.count!; i++ ) {
				result.push( newBlocks[ newIndex++ ] );
			}
		} else {
			// Matched blocks - preserve clientIds from prev render.
			for ( let i = 0; i < chunk.count!; i++ ) {
				const newBlock = newBlocks[ newIndex++ ];
				const prevBlock = prevBlocks[ prevIndex++ ];
				result.push( {
					...newBlock,
					clientId: prevBlock.clientId,
					innerBlocks: preserveClientIds(
						newBlock.innerBlocks!,
						prevBlock.innerBlocks!
					),
				} );
			}
		}
	}

	return result;
}
