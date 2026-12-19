import { describe, expect, it } from 'vitest';
import { findHardcodedColors } from '../colors.ts';

describe( 'getContext', () => {
	it( 'describes the rule, the rule around it, the variable values, and the tokens of the file', () => {
		const [ finding ] = findHardcodedColors(
			[
				'.list {',
				'	.item {',
				'		cursor: pointer;',
				'',
				'		&:hover {',
				'			background: $gray-100;',
				'		}',
				'	}',
				'',
				'	.label {',
				'		color: var(--wpds-color-foreground-content-neutral);',
				'	}',
				'}',
			].join( '\n' ),
			'packages/example/style.scss'
		);

		expect( finding.context ).toEqual( {
			file: 'packages/example/style.scss',
			property: 'background',
			hardcodedValue: '$gray-100',
			scssVariables: { '$gray-100': '#f0f0f0' },
			selector: '.list .item:hover',
			declarationsInRule: [ 'background: $gray-100' ],
			parentRule: {
				selector: '.list .item',
				declarations: [ 'cursor: pointer' ],
			},
			colorTokensInFile: [
				'.list .label { color: var(--wpds-color-foreground-content-neutral) }',
			],
		} );
	} );
} );
