/**
 * Whether the editor resolves a Navigation block's `slug` reference.
 *
 * Slug references are behind the `gutenberg-navigation-menu-slugs` experiment
 * while they are proven in the plugin. `lib/experimental/editor-settings.php`
 * sets the global this reads.
 *
 * The `slug` attribute is registered either way, so a block saved under the
 * experiment keeps its slug when the experiment is switched off. Only whether
 * the editor acts on it is gated.
 *
 * @return Whether a slug reference should be resolved.
 */
export default function isSlugReferenceEnabled(): boolean {
	return !! (
		window as Window & { __experimentalNavigationMenuSlugs?: boolean }
	 ).__experimentalNavigationMenuSlugs;
}
