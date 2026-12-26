/**
 * Whether the editor resolves a Navigation block's `slug` reference.
 *
 * Slug references are behind the `gutenberg-navigation-menu-slugs` experiment
 * while they are proven in the plugin. `lib/experimental/editor-settings.php`
 * sets the global this reads.
 *
 * The `slug` attribute is registered either way, because `block.json` is
 * static. Without the experiment the editor ignores a slug, as it did before
 * slugs existed, so the block is treated as having no reference and is given
 * the fallback menu like any other. Switching the experiment off after using
 * it is not supported.
 *
 * @return Whether a slug reference should be resolved.
 */
export default function isSlugReferenceEnabled(): boolean {
	return !! (
		window as Window & { __experimentalNavigationMenuSlugs?: boolean }
	 ).__experimentalNavigationMenuSlugs;
}
