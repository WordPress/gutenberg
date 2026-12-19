import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './exec.mts';

const probes = {
	'@wordpress/escape-html': [
		'escapeAttribute',
		'const escaped: string = escapeAttribute( "<" );',
		'escapeAttribute( 42 );',
	],
	'@wordpress/hooks': [
		'createHooks',
		'const exists: boolean = createHooks().hasAction( "example" );',
		'createHooks().hasAction( 42 );',
	],
	'@wordpress/i18n': [
		'__',
		'const translated: string = __( "example" );',
		'__( 42 );',
	],
	'@wordpress/element': [
		'isEmptyElement',
		'const empty: boolean = isEmptyElement( null );',
		'const invalid: string = isEmptyElement( null );',
	],
};

export async function checkConsumerTypes( {
	name,
	dir,
	nodePath,
	compiler,
	env,
	logFile,
} ) {
	const [ symbol, use, invalid ] = probes[ name ];
	for ( const extension of [ 'mts', 'cts' ] ) {
		writeFileSync(
			join( dir, `probe.${ extension }` ),
			[
				`import { ${ symbol } } from "${ name }";`,
				use,
				'// @ts-expect-error The argument must satisfy the published declaration.',
				invalid,
				'',
			].join( '\n' )
		);
	}
	const result = await run(
		nodePath,
		[
			compiler,
			'--noEmit',
			'--strict',
			'--skipLibCheck',
			'--module',
			'NodeNext',
			'probe.mts',
			'probe.cts',
		],
		{ cwd: dir, env, logFile, check: false }
	);
	return result.code === 0;
}
