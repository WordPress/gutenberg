// Base styles for the content rendered within the BlockCanvas iframe.
// The import resolver maps each LTR and RTL `build-style` stylesheet to the
// same source file, though Vite loads them as two different files.
/* eslint-disable import/no-duplicates */
import componentsStyles from '@wordpress/components/build-style/style.css?raw';
import componentsStylesRtl from '@wordpress/components/build-style/style-rtl.css?raw';
import blockEditorContentStyles from '@wordpress/block-editor/build-style/content.css?raw';
import blockEditorContentStylesRtl from '@wordpress/block-editor/build-style/content-rtl.css?raw';
import blockLibraryStyles from '@wordpress/block-library/build-style/style.css?raw';
import blockLibraryStylesRtl from '@wordpress/block-library/build-style/style-rtl.css?raw';
import blockLibraryThemeStyles from '@wordpress/block-library/build-style/theme.css?raw';
import blockLibraryThemeStylesRtl from '@wordpress/block-library/build-style/theme-rtl.css?raw';
import blockLibraryEditorStyles from '@wordpress/block-library/build-style/editor.css?raw';
import blockLibraryEditorStylesRtl from '@wordpress/block-library/build-style/editor-rtl.css?raw';
/* eslint-enable import/no-duplicates */

const editorStyles = [
	{
		css: `
        body {
            font-family: Arial;
            font-size: 16px;
        }
        p {
            font-size: inherit;
            line-height: inherit;
        }
        ul,
        ol {
            margin: 0;
            padding: 0;
        }
    
        ul li,
        ol li {
            margin-bottom: initial;
        }
    
        ul {
            list-style-type: disc;
        }
    
        ol {
            list-style-type: decimal;
        }
    
        ul ul,
        ol ul {
            list-style-type: circle;
        }
    
        .wp-block {
            max-width: 700px;    
            margin-left: auto;
            margin-right: auto;
        }
        .wp-block[data-align="wide"],
        .wp-block.alignwide {
            max-width: 900px;
        }
        .wp-block[data-align="full"],
        .wp-block.alignfull {
            max-width: none;
        }
        `,
	},
];

/**
 * Styles to pass to `BlockCanvas`, keyed by the Storybook text direction.
 */
export const contentStyles = {
	ltr: [
		{ css: componentsStyles },
		{ css: blockLibraryStyles },
		{ css: blockEditorContentStyles },
		{ css: blockLibraryThemeStyles },
		{ css: blockLibraryEditorStyles },
		...editorStyles,
	],
	rtl: [
		{ css: componentsStylesRtl },
		{ css: blockLibraryStylesRtl },
		{ css: blockEditorContentStylesRtl },
		{ css: blockLibraryThemeStylesRtl },
		{ css: blockLibraryEditorStylesRtl },
		...editorStyles,
	],
};
