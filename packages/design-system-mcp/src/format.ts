import type { Component, ComponentDetail, Pattern } from './types.ts';

/**
 * Move every heading in a markdown document one level down, so that a document
 * starting at `#` can be nested under the `#` heading of another. Lines inside
 * fenced code blocks are left as they are.
 *
 * @param markdown - The markdown document.
 * @return The markdown with its headings one level lower.
 */
function demoteHeadings( markdown: string ): string {
	let inFence = false;
	return markdown
		.split( '\n' )
		.map( ( line ) => {
			if ( /^\s*(```|~~~)/.test( line ) ) {
				inFence = ! inFence;
			}
			return ! inFence && /^#{1,5} /.test( line ) ? `#${ line }` : line;
		} )
		.join( '\n' );
}

/**
 * Format the component list as markdown.
 *
 * @param components - The components to format.
 * @return Formatted markdown.
 */
export function formatComponents( components: Component[] ): string {
	const lines = [ '# WordPress Design System Components' ];

	for ( const component of components ) {
		// Descriptions can continue with usage notes and code examples. Only
		// the first paragraph is short enough to summarize the component.
		const description = component.description.split( /\n\s*\n/, 1 )[ 0 ];
		lines.push( '', `## ${ component.name }` );
		if ( description ) {
			lines.push( '', description );
		}
	}

	return lines.join( '\n' );
}

/**
 * Format a single component's detail as markdown documentation.
 *
 * @param detail - The component detail to format.
 * @return Formatted markdown.
 */
export function formatComponentDetail( detail: ComponentDetail ): string {
	const lines = [
		`# ${ detail.name }`,
		'',
		`**Package:** \`${ detail.packageName }\``,
	];

	if ( detail.description ) {
		lines.push( '', detail.description );
	}

	if ( detail.importStatement ) {
		lines.push(
			'',
			'## Import',
			'',
			'```ts',
			detail.importStatement,
			'```'
		);
	}

	if ( detail.props.length > 0 ) {
		lines.push( '', '## Props', '' );
		for ( const prop of detail.props ) {
			const required = prop.required ? ' **(required)**' : '';
			const defaultNote = prop.defaultValue
				? ` (default: \`${ prop.defaultValue }\`)`
				: '';
			lines.push(
				`### \`${ prop.name }\`: \`${ prop.type }\`${ required }${ defaultNote }`,
				''
			);
			if ( prop.description ) {
				lines.push( prop.description, '' );
			}
		}
	}

	if ( detail.stories.length > 0 ) {
		lines.push( '', '## Examples', '' );
		for ( const story of detail.stories ) {
			lines.push( `### ${ story.name }` );
			if ( story.description ) {
				lines.push( '', story.description );
			}
			if ( story.snippet ) {
				lines.push( '', '```tsx', story.snippet, '```' );
			}
			lines.push( '' );
		}
	}

	for ( const guide of detail.migrationGuides ) {
		lines.push( '', demoteHeadings( guide.content ) );
	}

	return lines.join( '\n' );
}

/**
 * Format the pattern list as markdown.
 *
 * @param patterns - The patterns to format.
 * @return Formatted markdown.
 */
export function formatPatterns( patterns: Pattern[] ): string {
	const lines = [
		'# WordPress Design System Patterns',
		'',
		'Call `get_pattern_details` with a slug for the full guidance.',
	];

	for ( const pattern of patterns ) {
		lines.push(
			'',
			`## ${ pattern.title }`,
			'',
			`**Slug:** \`${ pattern.slug }\``,
			'',
			pattern.description
		);
	}

	return lines.join( '\n' );
}
