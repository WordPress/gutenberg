import type { CSSProperties, ReactNode } from 'react';
import type { ButtonProps } from '../button/types';
import type { ComponentProps } from '../utils/types';

/**
 * How much space each row takes.
 *
 * - `default`: rows on a settings screen.
 * - `compact`: rows in a narrow space, such as the block inspector.
 */
export type Density = 'default' | 'compact';

/**
 * How the rows of a group look together.
 *
 * - `joined`: one frame, with a line between rows.
 * - `detached`: a frame per row, with a gap between them.
 */
export type GroupVariant = 'joined' | 'detached';

/**
 * A move of one row to a new position, both counted from 0 among the rows
 * of the group.
 */
export interface ReorderDetails {
	/**
	 * The position of the row before the move.
	 */
	fromIndex: number;

	/**
	 * The position of the row after the move.
	 */
	toIndex: number;
}

export interface GroupProps extends ComponentProps< 'ul' > {
	/**
	 * Any mix of `Item.LinkRow`, `Item.ButtonRow` and `Item.ContentRow`.
	 */
	children?: ReactNode;

	/**
	 * How the rows look together. Both variants are one list.
	 *
	 * - `joined`: one frame, with a line between rows. For uniform rows,
	 *   such as settings.
	 * - `detached`: a frame per row. For rows that each stand alone, such
	 *   as connectors.
	 *
	 * @default "joined"
	 */
	variant?: GroupVariant;

	/**
	 * How much space each row takes.
	 *
	 * @default "default"
	 */
	density?: Density;

	/**
	 * Makes the rows sortable. Called when users move a row with the
	 * `Item.ReorderHandle` of the row, by dragging it or from its menu.
	 * Update the order of the rows in the same update, and give each row a
	 * stable `key`, so that focus stays on the handle of the moved row.
	 */
	onReorder?: ( details: ReorderDetails ) => void;
}

interface StandaloneRowProps {
	/**
	 * How much space the row takes. Inside an `Item.Group`, the group sets
	 * it instead.
	 *
	 * @default "default"
	 */
	density?: Density;
}

export interface LinkRowProps
	extends
		Omit<
			ComponentProps< 'a' >,
			'children' | 'target' | 'className' | 'style'
		>,
		StandaloneRowProps {
	/**
	 * Classes for the row. The `ref`, `render` and other props go to the
	 * link that covers the row.
	 */
	className?: string;

	/**
	 * Styles for the row.
	 */
	style?: CSSProperties;

	/**
	 * Where to open the linked document. `"_blank"` also adds the new-tab
	 * arrow at the end of the row and the accessible new-tab notice.
	 *
	 * When both `target` and `openInNewTab` are set, `target` determines the
	 * browsing context, and whether the row shows the arrow and the notice.
	 */
	target?: ComponentProps< 'a' >[ 'target' ];

	/**
	 * Adds the new-tab arrow at the end of the row and the accessible notice
	 * for opening in a new tab. Defaults `target` to `"_blank"` when no
	 * explicit target is set.
	 *
	 * @default false
	 */
	openInNewTab?: boolean;

	/**
	 * The parts of the row. Include an `Item.Label`, which names the link,
	 * unless you pass `aria-label` or `aria-labelledby`.
	 */
	children?: ReactNode;
}

export interface ButtonRowProps
	extends
		Omit<
			ButtonProps,
			| 'children'
			| 'variant'
			| 'tone'
			| 'size'
			| 'loading'
			| 'loadingAnnouncement'
			| 'aria-pressed'
			| 'className'
			| 'style'
		>,
		StandaloneRowProps {
	/**
	 * Not supported: a row has no pressed style. For an on and off setting,
	 * use an `Item.ContentRow` with a `Switch` in `Item.Actions`.
	 */
	'aria-pressed'?: never;

	/**
	 * Classes for the row. The `ref`, `render` and other props go to the
	 * button that covers the row.
	 */
	className?: string;

	/**
	 * Styles for the row.
	 */
	style?: CSSProperties;

	/**
	 * The parts of the row. Include an `Item.Label`, which names the button,
	 * unless you pass `aria-label` or `aria-labelledby`.
	 */
	children?: ReactNode;
}

export interface ContentRowProps
	extends ComponentProps< 'div' >, StandaloneRowProps {
	/**
	 * The parts of the row. Only the controls in `Item.Actions`, and the
	 * `Item.ReorderHandle` in a sortable group, are interactive.
	 */
	children?: ReactNode;
}

export interface VisualProps extends ComponentProps< 'span' > {
	/**
	 * An icon, thumbnail or swatch. Assistive technology skips it, so it
	 * must not carry meaning of its own or hold a control.
	 */
	children?: ReactNode;
}

export interface LabelProps extends ComponentProps< 'span' > {
	/**
	 * The name of the row: text or non-interactive inline markup, such as
	 * `mark`. In a link or button row it names the control: the row sets its
	 * `id`, and assistive technology reads it only as that name, so do not
	 * render it as a heading.
	 */
	children?: ReactNode;
}

export interface DescriptionProps extends ComponentProps< 'span' > {
	/**
	 * Supporting text or non-interactive inline markup, at most about 150
	 * characters. In a link or button row it also describes the control, and
	 * the row sets its `id`.
	 */
	children?: ReactNode;
}

export interface MetaProps extends ComponentProps< 'div' > {
	/**
	 * A status or value, such as a `Badge`. Keep it static: controls go in
	 * `Item.Actions`. In a link or button row it also describes the control,
	 * and the row sets its `id`.
	 */
	children?: ReactNode;
}

export interface ActionsProps extends ComponentProps< 'div' > {
	/**
	 * The controls of the row. Give each one an accessible name that
	 * includes its row, such as "Reset background color": the row does not
	 * add its label. Start that name with the visible text of the control.
	 */
	children?: ReactNode;
}

export interface ReorderHandleProps extends Omit<
	ComponentProps< 'button' >,
	'render'
> {
	/**
	 * The accessible name of the handle, which includes its row, such as
	 * "Reorder Title". It also labels the tooltip.
	 */
	label: string;
}
