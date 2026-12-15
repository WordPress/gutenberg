export interface ManifestComponent {
	id: string;
	name: string;
	/**
	 * The story file path. Missing from the entry Storybook creates for an MDX
	 * document attached to a story file that is not in the manifest itself.
	 */
	path?: string;
	description?: string;
	/**
	 * MDX documents attached to the story file, keyed by docs ID.
	 */
	docs?: Record< string, ManifestDoc >;
	stories?: Array< {
		name: string;
		snippet?: string;
		description?: string;
	} >;
	reactComponentMeta?: {
		description?: string;
		displayName?: string;
		exportName?: string;
		props?: Record<
			string,
			{
				required?: boolean;
				type?: { name: string; raw?: string };
				description?: string;
				defaultValue?: { value: string } | null;
			}
		>;
	};
}

export interface Component {
	name: string;
	description: string;
	packageName: string;
}

export interface ComponentProp {
	name: string;
	type: string;
	required: boolean;
	description: string;
	defaultValue: string | null;
}

export interface ComponentDetail {
	name: string;
	description: string;
	packageName: string;
	importStatement: string | null;
	props: ComponentProp[];
	stories: Array< {
		name: string;
		snippet?: string;
		description?: string;
	} >;
	migrationGuides: MigrationGuide[];
}

export interface MigrationGuide {
	/**
	 * The Storybook docs ID, e.g. `components-checkboxcontrol--migration-guide`.
	 */
	id: string;
	/**
	 * The guide's markdown, starting at its `#` heading.
	 */
	content: string;
	/**
	 * Storybook component IDs of the components the guide migrates to, e.g.
	 * `design-system-components-form-checkboxcontrol`.
	 */
	targetIds: string[];
}

export interface ManifestDoc {
	id: string;
	title?: string;
	content?: string;
}

export interface Pattern {
	slug: string;
	title: string;
	description: string;
	content: string;
}
