import type { ComponentManifest } from 'storybook/internal/types';

/**
 * A prop as it appears in the manifest.
 */
export interface PropInfo {
	/**
	 * The prop's description.
	 */
	description?: string;
}

/**
 * A component or subcomponent in the manifest. Based on Storybook's
 * `ComponentManifest`, adding the `reactComponentMeta` docgen output that
 * Storybook writes but does not type, and typing `subcomponents` recursively
 * (Storybook types them as a narrower shape without props).
 */
export type ManifestNode = Omit< ComponentManifest, 'subcomponents' > & {
	reactComponentMeta?: { props?: Record< string, PropInfo > };
	subcomponents?: Record< string, ManifestNode >;
};

/**
 * A component built up from one or more manifest entries that share a name.
 */
export interface CombinedComponent {
	/**
	 * The component name.
	 */
	name: string;
	/**
	 * Visible prop names.
	 */
	props: Set< string >;
	/**
	 * Subcomponents by name.
	 */
	subcomponents: Map< string, CombinedComponent >;
}

/**
 * A component as written to the snapshot file.
 */
export interface SnapshotEntry {
	/**
	 * The component name.
	 */
	name: string;
	/**
	 * Sorted visible prop names.
	 */
	props: string[];
	/**
	 * Sorted subcomponents.
	 */
	subcomponents?: SnapshotEntry[];
}

/**
 * The parts of the static Storybook index that the smoke test reads.
 */
export interface SmokeStoryIndex {
	entries: Record< string, { id: string; type: string; tags?: string[] } >;
}

/**
 * The Storybook channel that the preview exposes on its global.
 */
export interface StorybookPreviewGlobal {
	__STORYBOOK_ADDONS_CHANNEL__?: {
		last: (
			eventName: string
		) => [ { storyId?: string; status?: string } ] | undefined;
	};
}

/**
 * The parts of the Storybook index that the sidebar check reads.
 */
export interface SidebarStoryIndex {
	entries: Record< string, { title: string; type: string; name: string } >;
}
