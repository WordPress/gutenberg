import WelcomeGuideEditor from './editor';
import WelcomeGuidePage from './page';
import WelcomeGuideTemplate from './template';
import type { WelcomeGuideProps } from './types';

export default function WelcomeGuide( { postType }: WelcomeGuideProps ) {
	return (
		<>
			<WelcomeGuideEditor />
			{ postType === 'page' && <WelcomeGuidePage /> }
			{ postType === 'wp_template' && <WelcomeGuideTemplate /> }
		</>
	);
}
