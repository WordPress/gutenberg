/**
 * Renders a rehearsal run as Markdown.
 */

const cell = ( value ) => String( value ?? '' ).replace( /\|/g, '\\|' );
const minutes = ( ms ) => `${ ( ms / 60000 ).toFixed( 1 ) } min`;
const short = ( sha ) => ( sha ? sha.slice( 0, 12 ) : '' );

/**
 * Renders the report.
 *
 * @param {Object} run Run record from `run.json`.
 *
 * @return {string} Markdown.
 */
export function renderReport( run ) {
	const lines = [];
	const push = ( ...items ) => lines.push( ...items );
	push(
		`# npm release rehearsal: ${ run.runId }`,
		'',
		`CLI under test: \`${ run.inputs.cliCommit }\` (${ run.inputs.cliDescription }).`,
		'',
		'## Inputs',
		'',
		'| Input | Value |',
		'| --- | --- |',
		`| Fixed UTC time | ${ run.inputs.fixedTime } |`,
		`| Source repository tags | ${ run.inputs.sourceTagCount } (list SHA-256 \`${ run.inputs.sourceTagListSha256 }\`) |`,
		...Object.entries( run.inputs.branches ).map(
			( [ branch, sha ] ) => `| \`${ branch }\` | \`${ sha }\` |`
		),
		`| Node.js | ${ run.toolchain.node.version } (${ run.toolchain.node.archive }, SHA-256 \`${ run.toolchain.node.sha256 }\`) |`,
		`| npm | ${ run.toolchain.npm.version } (installed as \`${ run.toolchain.npm.spec }\`) |`,
		`| Git | ${ run.toolchain.git } |`,
		`| Platform | ${ run.toolchain.platform } |`,
		`| Registry | <${ run.inputs.registryUrl }> |`,
		run.snapshot
			? `| Snapshot | \`${ run.snapshot.dir }\`: ${ run.snapshot.files } files, SHA-256 of listing \`${ run.snapshot.listingSha256 }\` |`
			: '| Snapshot | recorded when the run ends |',
		'',
		'Every CLI step runs `node --import freeze-clock.mts tools/release/cli.js <route args> --ci --repository-path <publishing checkout>` in the CLI checkout, with the Node.js and npm above first on `PATH`, an empty `HOME`, `NPM_CONFIG_USERCONFIG` and `NODE_AUTH_TOKEN` as actions/setup-node sets them for the fixture registry, and a `git` wrapper that sets `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE` to the fixed time of the scenario. `run.json` lists every command with its exit status.',
		'',
		'## Summary',
		'',
		'| Scenario | Steps (exit status) | Uploads | Package tags | Checks | Duration |',
		'| --- | --- | ---: | ---: | --- | ---: |'
	);
	for ( const scenario of run.scenarios ) {
		if ( scenario.unsupported ) {
			push(
				`| ${ scenario.name } | not run | | | ${ cell( scenario.unsupported ) } | |`
			);
			continue;
		}
		if ( scenario.error ) {
			push(
				`| ${ scenario.name } | harness error | | | ${ cell( scenario.error.split( '\n' )[ 0 ] ) } | |`
			);
			continue;
		}
		const failed = scenario.checks.filter( ( check ) => ! check.pass );
		push(
			`| ${ scenario.name } | ${ scenario.steps
				.map( ( step ) => ( step.skipped ? 'skipped' : step.code ) )
				.join( ', ' ) } | ${ scenario.state.uploads.length } | ${
				scenario.state.tags.length
			} | ${
				failed.length
					? `${ failed.length } of ${ scenario.checks.length } failed`
					: `${ scenario.checks.length } passed`
			} | ${ minutes( scenario.durationMs ) } |`
		);
	}

	for ( const scenario of run.scenarios ) {
		push( '', `## ${ scenario.name }`, '', scenario.summary, '' );
		if ( scenario.unsupported ) {
			push( `Not run: ${ scenario.unsupported }` );
			continue;
		}
		if ( scenario.error ) {
			push( 'The harness failed:', '', '```text', scenario.error, '```' );
			continue;
		}
		if ( Object.keys( scenario.inputs ).length ) {
			push(
				`Input commits: ${ Object.entries( scenario.inputs )
					.map(
						( [ branch, sha ] ) => `\`${ branch }\` at \`${ sha }\``
					)
					.join( ', ' ) }.`,
				''
			);
		}
		if ( scenario.seeded ) {
			push(
				`Seeded registry versions with gitHead \`${ '0'.repeat( 40 ) }\`: ${ Object.entries(
					scenario.seeded
				)
					.map(
						( [ name, version ] ) => `\`${ name }@${ version }\``
					)
					.join( ', ' ) }.`,
				''
			);
		}
		push(
			'| Step | Expected | Exit | Uploads | Rejected pushes | Duration |'
		);
		push( '| --- | --- | ---: | ---: | ---: | ---: |' );
		scenario.steps.forEach( ( step, index ) => {
			push(
				`| ${ index + 1 }. ${ cell( step.label ) } | ${ step.expect } | ${
					step.skipped ? 'skipped' : step.code
				} | ${ step.uploads?.length ?? '-' } | ${
					step.pushes?.filter( ( p ) => p.rejectedBy ).length ?? '-'
				} | ${ step.skipped ? '-' : minutes( step.durationMs ) } |`
			);
		} );
		const lastError = scenario.steps
			.filter( ( step ) => step.code && step.code !== 0 )
			.map( ( step ) => step.errorTail )
			.filter( Boolean );
		if ( lastError.length ) {
			push( '', 'Last CLI output of each failed step:', '' );
			for ( const tail of lastError ) {
				push( '```text', tail, '```', '' );
			}
		}
		push( '', `### ${ scenario.name }: checks`, '' );
		for ( const check of scenario.checks ) {
			push(
				`- ${ check.pass ? 'Pass' : '**Fail**' }: ${ check.name }${
					check.detail ? ` (${ check.detail })` : ''
				}`
			);
		}
		const { state } = scenario;
		push(
			'',
			`### ${ scenario.name }: Git`,
			'',
			`Version commits: ${
				state.preparedCommits
					.map( ( sha ) => `\`${ sha }\`` )
					.join( ', ' ) || 'none'
			}. Package tags created: ${ state.tags.length } (${
				state.tags.filter( ( t ) => t.annotated ).length
			} annotated).`,
			''
		);
		for ( const [ branch, commits ] of Object.entries(
			state.branchCommits
		) ) {
			push(
				`- \`${ branch }\`: ${ commits
					.map(
						( c ) =>
							`\`${ short( c.commit ) }\` ${ c.message.split( '\n' )[ 0 ] } (${
								c.files.length
							} files)`
					)
					.join( '; ' ) }`
			);
		}
		for ( const branch of state.truncatedBranches ?? [] ) {
			push( `- \`${ branch }\` has more commits than shown.` );
		}
		const preparedCreated = state.refChanges.created.filter( ( { ref } ) =>
			ref.startsWith( 'refs/npm-release/' )
		);
		for ( const change of state.refChanges.created ) {
			if ( ! change.ref.startsWith( 'refs/npm-release/' ) ) {
				push( `- created \`${ change.ref }\`` );
			}
		}
		if ( preparedCreated.length ) {
			push(
				`- prepared release refs created and still present at the end: ${ preparedCreated.length }`
			);
		}
		for ( const change of state.refChanges.deleted ) {
			push( `- deleted \`${ change.ref }\`` );
		}
		push( '', `### ${ scenario.name }: registry`, '' );
		push(
			`Uploads: ${ state.uploads.length }. Requests: ${ Object.entries(
				state.registryRequests
			)
				.map( ( [ key, count ] ) => `${ key } ×${ count }` )
				.join( ', ' ) }.`
		);
		if ( state.uploads.length ) {
			push(
				'',
				'<details><summary>Uploaded versions</summary>',
				'',
				'| Package | Version | gitHead | Files | Unpacked bytes |',
				'| --- | --- | --- | ---: | ---: |',
				...state.uploads.map( ( upload ) => {
					const artifact = state.artifacts.find(
						( a ) =>
							a.name === upload.name &&
							a.version === upload.version
					);
					return `| ${ upload.name } | ${ upload.version } | \`${ short(
						upload.gitHead
					) }\` | ${ artifact?.files ?? '' } | ${
						artifact?.unpackedSize ?? ''
					} |`;
				} ),
				'',
				'</details>'
			);
		}
		if ( scenario.consumers?.length ) {
			push( '', `### ${ scenario.name }: consumer installs`, '' );
			for ( const consumer of scenario.consumers ) {
				push(
					`- ${ consumer.pass ? 'Pass' : '**Fail**' }: \`${ consumer.name }@${
						consumer.version
					}\`: require ${
						consumer.requireError
							? `failed (${ consumer.requireError })`
							: `${ consumer.requireKeys } exports`
					}, import ${
						consumer.importError
							? `failed (${ consumer.importError })`
							: `${ consumer.importKeys } exports`
					}, types ${
						consumer.types
							? `\`${ consumer.types }\` ${
									consumer.typesExist ? 'present' : 'missing'
								}`
							: 'not declared'
					}${
						consumer.localLinks?.length
							? `, local links: ${ consumer.localLinks.join( ', ' ) }`
							: ''
					}${ consumer.error ? `, ${ consumer.error }` : '' }`
				);
			}
		}
	}
	push( '' );
	return lines.join( '\n' );
}
