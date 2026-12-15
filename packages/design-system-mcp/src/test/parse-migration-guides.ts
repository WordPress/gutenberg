import { describe, expect, it } from 'vitest';
import { parseMigrationGuides } from '../parse-migration-guides';

const MDX = `import { Markdown, Meta } from '@storybook/addon-docs/blocks';
import * as ToggleControlStories from './index.story';

<Meta of={ ToggleControlStories } name="Migration Guide" tags={ [ 'manifest' ] } />

# ToggleControl migration guide

Migrate from [\`ToggleControl\`](?path=/docs/components-togglecontrol--docs) in \`@wordpress/components\` to [\`SwitchControl\`](?path=/docs/design-system-components-form-switchcontrol--docs) in \`@wordpress/ui\`. For custom compositions, use [\`Switch\`](?path=/docs/design-system-components-form-primitives-switch--docs).

## Prop mapping

<Markdown>{ \`
| \\\`@wordpress/components\\\` | \\\`@wordpress/ui\\\` |
| --- | --- |
| \\\`onChange\\\` | \\\`onCheckedChange\\\` |
\` }</Markdown>

See [\`Notice\`](?path=/docs/design-system-components-notice--docs).
`;

const ID = 'components-togglecontrol--migration-guide';

const SERVED_IDS = [
	'design-system-components-form-switchcontrol',
	'design-system-components-form-primitives-switch',
	'design-system-components-notice',
];

function manifestWith( id: string, content: string ) {
	const [ componentId ] = id.split( '--' );
	return {
		[ componentId ]: {
			id: componentId,
			name: componentId,
			docs: {
				[ id ]: { id, title: 'Components/ToggleControl', content },
			},
		},
	};
}

describe( 'parseMigrationGuides', () => {
	it( 'should parse a guide attached to an entry without a story file', () => {
		const [ guide ] = parseMigrationGuides(
			manifestWith( ID, MDX ),
			SERVED_IDS
		);

		expect( guide.id ).toBe( ID );
		expect( guide.content ).toMatch( /^# ToggleControl migration guide\n/ );
		expect( guide.content ).not.toContain( '<Meta' );
	} );

	it( 'should map the guide to the served components linked in its introduction', () => {
		const [ guide ] = parseMigrationGuides(
			manifestWith( ID, MDX ),
			SERVED_IDS
		);

		// The legacy component is not served, and the `Notice` link comes after
		// the introduction.
		expect( guide.targetIds ).toEqual( [
			'design-system-components-form-switchcontrol',
			'design-system-components-form-primitives-switch',
		] );
	} );

	it( 'should unwrap Markdown blocks', () => {
		const [ guide ] = parseMigrationGuides(
			manifestWith( ID, MDX ),
			SERVED_IDS
		);

		expect( guide.content ).toContain(
			'## Prop mapping\n\n| `@wordpress/components` | `@wordpress/ui` |\n| --- | --- |\n| `onChange` | `onCheckedChange` |\n\nSee'
		);
		expect( guide.content ).not.toContain( '<Markdown>' );
	} );

	it( 'should ignore attached docs that are not migration guides', () => {
		expect(
			parseMigrationGuides(
				manifestWith( 'components-togglecontrol--docs', MDX ),
				SERVED_IDS
			)
		).toEqual( [] );
	} );

	it( 'should ignore a guide that links to no served component', () => {
		expect( parseMigrationGuides( manifestWith( ID, MDX ), [] ) ).toEqual(
			[]
		);
	} );

	it( 'should ignore a guide without a heading', () => {
		expect(
			parseMigrationGuides(
				manifestWith(
					ID,
					'See [`SwitchControl`](?path=/docs/design-system-components-form-switchcontrol--docs).'
				),
				SERVED_IDS
			)
		).toEqual( [] );
	} );
} );
