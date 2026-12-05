import type { Meta, StoryFn } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import SandBox from '..';

const meta: Meta< typeof SandBox > = {
	tags: [ 'manifest' ],
	component: SandBox,
	title: 'Components/@wordpress-components/Utilities/SandBox',
	id: 'components-sandbox',
	argTypes: {
		onFocus: { control: false },
	},
	args: {
		onFocus: fn(),
	},
	parameters: {
		controls: { expanded: true },
		docs: { canvas: { sourceState: 'shown' } },
		componentStatus: {
			status: 'recommended',
			whereUsed: 'global',
		},
	},
};
export default meta;

const Template: StoryFn< typeof SandBox > = ( args ) => <SandBox { ...args } />;

export const Default = Template.bind( {} );
Default.args = {
	title: 'Sandbox preview',
	html: '<p>Arbitrary HTML content</p>',
	allowForms: false,
};

export const WithForm = Template.bind( {} );
WithForm.args = {
	title: 'Sandbox preview with form',
	html: '<form action="#"><label for="name">Name</label><input id="name" type="text" /><button type="submit">Submit</button></form>',
	allowForms: true,
};

// The iframe's height is set by its container, not by its content, so sizes in
// viewport units are safe to keep.
const FixedHeightTemplate: StoryFn< typeof SandBox > = ( args ) => (
	<>
		<style>
			{ '.sandbox-story-fixed-height iframe { height: 100%; }' }
		</style>
		<div className="sandbox-story-fixed-height" style={ { height: 300 } }>
			<SandBox { ...args } />
		</div>
	</>
);

export const PreserveViewportUnits = FixedHeightTemplate.bind( {} );
PreserveViewportUnits.args = {
	title: 'Sandbox preview with viewport units',
	html: '<style>.box { min-height: 50vh; background: #dde; }</style><div class="box">This box is 50vh tall, half of the 300px iframe.</div>',
	preserveViewportUnits: true,
};
