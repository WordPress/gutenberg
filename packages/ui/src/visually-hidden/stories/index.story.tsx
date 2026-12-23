import type { Meta, StoryObj } from '@storybook/react-vite';
import { useId } from '@wordpress/element';
import { VisuallyHidden } from '../';
import { Text } from '../../text';

const meta: Meta< typeof VisuallyHidden > = {
	tags: [ 'manifest' ],
	title: 'Components/@wordpress-ui/VisuallyHidden',
	id: 'design-system-components-visuallyhidden',
	component: VisuallyHidden,
	parameters: {
		componentStatus: {
			status: 'recommended',
			whereUsed: 'global',
		},
	},
};
export default meta;

type Story = StoryObj< typeof VisuallyHidden >;

export const Default: Story = {
	render: () => (
		<>
			<VisuallyHidden>This should not show.</VisuallyHidden>
			<div>
				This text will <VisuallyHidden>but not inline </VisuallyHidden>
				always show.
			</div>
		</>
	),
};

/**
 * Use the `render` prop to change the underlying HTML element.
 * By default, `VisuallyHidden` renders a `<div>`. Here it renders
 * a `<label>` instead, keeping the native label–input association
 * while hiding the label text visually.
 */
export const WithCustomElement: Story = {
	render: function WithCustomElementStory() {
		const inputId = useId();
		return (
			<>
				{ /* eslint-disable-next-line jsx-a11y/label-has-associated-control */ }
				<VisuallyHidden render={ <label htmlFor={ inputId } /> }>
					Accessible label
				</VisuallyHidden>
				<input
					id={ inputId }
					placeholder="This input has a visually hidden label"
				/>
			</>
		);
	},
};

/**
 * To hide another component that supports the `render` prop, keep
 * `VisuallyHidden` as the host and pass the other component to `render`.
 * Here, `Text` keeps its `<h2>` element, and `VisuallyHidden` only adds its
 * hiding styles.
 */
export const WithComponent: Story = {
	render: () => (
		<>
			<VisuallyHidden render={ <Text render={ <h2 /> } /> }>
				Section heading
			</VisuallyHidden>
			<Text render={ <p /> }>
				A screen reader announces the heading before this paragraph.
			</Text>
		</>
	),
};
