import { glob, rm } from 'node:fs/promises';

const pattern = 'fixtures/blocks/*.{json,serialized.html}';
for await ( const target of glob( pattern ) ) {
	await rm( target, { recursive: true, force: true } );
}
