import { rm } from 'node:fs/promises';
import glob from 'fast-glob';

const paths = await glob( 'fixtures/blocks/*.{json,serialized.html}', {
	onlyFiles: false,
} );
await Promise.all(
	paths.map( ( target ) =>
		rm( target, {
			recursive: true,
			force: true,
			maxRetries: 10,
			retryDelay: 100,
		} )
	)
);
