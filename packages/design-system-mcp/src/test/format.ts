import { describe, expect, it } from 'vitest';
import { formatComponents, formatComponentDetail } from '../format';

describe( 'formatComponents', () => {
	it( 'should format components as markdown sections with the first paragraph of each description', () => {
		const result = formatComponents( [
			{
				name: 'Button',
				description: 'A button.\n\n```jsx\n<Button />\n```',
				packageName: '@wordpress/ui',
			},
			{
				name: 'Badge',
				description: 'A badge.',
				packageName: '@wordpress/ui',
			},
		] );

		expect( result ).toBe(
			`# WordPress Design System Components

## Button

A button.

## Badge

A badge.`
		);
	} );

	it( 'should handle empty list', () => {
		expect( formatComponents( [] ) ).toBe(
			'# WordPress Design System Components'
		);
	} );

	it( 'should omit description when empty', () => {
		const result = formatComponents( [
			{
				name: 'Button',
				description: '',
				packageName: '@wordpress/ui',
			},
		] );

		expect( result ).toBe(
			`# WordPress Design System Components

## Button`
		);
	} );
} );

describe( 'formatComponentDetail', () => {
	it( 'should format name, package, and description', () => {
		const result = formatComponentDetail( {
			name: 'Button',
			description: 'A button component.',
			packageName: '@wordpress/ui',
			importStatement: null,
			props: [],
			stories: [],
			migrationGuides: [],
		} );

		expect( result ).toBe(
			`# Button

**Package:** \`@wordpress/ui\`

A button component.`
		);
	} );

	it( 'should format import statement', () => {
		const result = formatComponentDetail( {
			name: 'Button',
			description: '',
			packageName: '@wordpress/ui',
			importStatement: "import { Button } from '@wordpress/ui';",
			props: [],
			stories: [],
			migrationGuides: [],
		} );

		expect( result ).toBe(
			`# Button

**Package:** \`@wordpress/ui\`

## Import

\`\`\`ts
import { Button } from '@wordpress/ui';
\`\`\``
		);
	} );

	it( 'should format props with types and defaults', () => {
		const result = formatComponentDetail( {
			name: 'Button',
			description: '',
			packageName: '@wordpress/ui',
			importStatement: null,
			props: [
				{
					name: 'variant',
					type: 'string',
					required: false,
					description: 'The button variant.',
					defaultValue: "'solid'",
				},
				{
					name: 'children',
					type: 'ReactNode',
					required: true,
					description: 'Button content.',
					defaultValue: null,
				},
			],
			stories: [],
			migrationGuides: [],
		} );

		expect( result ).toBe(
			`# Button

**Package:** \`@wordpress/ui\`

## Props

### \`variant\`: \`string\` (default: \`'solid'\`)

The button variant.

### \`children\`: \`ReactNode\` **(required)**

Button content.
`
		);
	} );

	it( 'should format stories as code examples', () => {
		const result = formatComponentDetail( {
			name: 'Button',
			description: '',
			packageName: '@wordpress/ui',
			importStatement: null,
			props: [],
			stories: [
				{
					name: 'Default',
					snippet: '<Button>Click</Button>',
					description: 'A button with default settings.',
				},
				{ name: 'No Snippet' },
			],
			migrationGuides: [],
		} );

		expect( result ).toBe(
			`# Button

**Package:** \`@wordpress/ui\`

## Examples

### Default

A button with default settings.

\`\`\`tsx
<Button>Click</Button>
\`\`\`

### No Snippet
`
		);
	} );

	it( 'should omit sections when data is empty', () => {
		const result = formatComponentDetail( {
			name: 'Button',
			description: '',
			packageName: '@wordpress/ui',
			importStatement: null,
			props: [],
			stories: [],
			migrationGuides: [],
		} );

		expect( result ).toBe(
			`# Button

**Package:** \`@wordpress/ui\``
		);
	} );

	it( 'should append migration guides with their headings one level lower', () => {
		const result = formatComponentDetail( {
			name: 'SwitchControl',
			description: '',
			packageName: '@wordpress/ui',
			importStatement: null,
			props: [],
			stories: [],
			migrationGuides: [
				{
					id: 'components-togglecontrol--migration-guide',
					content: `# ToggleControl migration guide

Migrate from \`ToggleControl\`.

## Basic migration

\`\`\`sh
# Not a heading
\`\`\``,
					targetIds: [
						'design-system-components-form-switchcontrol',
					],
				},
			],
		} );

		expect( result ).toBe(
			`# SwitchControl

**Package:** \`@wordpress/ui\`

## ToggleControl migration guide

Migrate from \`ToggleControl\`.

### Basic migration

\`\`\`sh
# Not a heading
\`\`\``
		);
	} );
} );
