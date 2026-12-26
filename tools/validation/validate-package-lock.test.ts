import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const validatorPath = fileURLToPath(
	new URL( 'validate-package-lock.ts', import.meta.url )
);

test( 'skips the check with a warning when GUTENBERG_VALIDATE_PACKAGE_LOCK is NEVER', () => {
	const result = spawnSync( process.execPath, [ validatorPath ], {
		encoding: 'utf8',
		env: {
			...process.env,
			GUTENBERG_VALIDATE_PACKAGE_LOCK: 'NEVER',
			// An npm that cannot run fails the validator if it runs `npm ls`.
			npm_execpath: fileURLToPath(
				new URL( 'missing-npm-cli.js', import.meta.url )
			),
		},
	} );

	expect( result.status ).toBe( 0 );
	expect( result.stderr ).toContain(
		'GUTENBERG_VALIDATE_PACKAGE_LOCK=NEVER'
	);
} );
