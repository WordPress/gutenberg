/**
 * A local npm registry for release rehearsals.
 *
 * Reads that the fixture cannot answer from its own state go to the public
 * registry as GET requests and are saved in a snapshot directory. Later runs
 * read the snapshot first, so two runs that share a snapshot see the same
 * metadata and tarballs. Writes never leave the fixture.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { compare, maxStable } from './semver.mts';

const PUBLIC_REGISTRY = 'https://registry.npmjs.org';
const NAME = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;

/**
 * @typedef {Object} PublishFault
 *
 * @property {'fail'|'drop'} action  `fail` answers 500 without storing the version. `drop` stores the version and closes the connection without a response.
 * @property {number}        [after] Successful publishes since the fault was set before it applies. Defaults to 0.
 * @property {number}        [times] How many publishes it applies to. Defaults to Infinity.
 * @property {string[]}      [names] Package names it applies to. Defaults to all.
 */

/**
 * Starts the registry fixture.
 *
 * @param {Object}  options             Options.
 * @param {string}  [options.host]      Listening address. Defaults to 127.0.0.1.
 * @param {number}  options.port        Listening port.
 * @param {string}  options.stateDir    Directory for published metadata and tarballs.
 * @param {string}  options.snapshotDir Directory for saved public registry responses.
 * @param {string}  options.fixedTime   ISO time. Public versions published later are hidden, and local publishes record this time.
 * @param {string}  options.token       The only accepted auth token.
 * @param {string}  [options.username]  Name returned by whoami.
 * @param {boolean} [options.offline]   Fail instead of reading from the public registry.
 * @param {string}  [options.upstream]  Public registry URL.
 *
 * @return {Promise<Object>} Running registry.
 */
export async function startRegistry( {
	host = '127.0.0.1',
	port,
	stateDir,
	snapshotDir,
	fixedTime,
	token,
	username = 'rehearsal',
	offline = false,
	upstream = PUBLIC_REGISTRY,
} ) {
	const fixedMs = Date.parse( fixedTime );
	if ( Number.isNaN( fixedMs ) ) {
		throw new Error( `Invalid fixed time: ${ fixedTime }` );
	}
	fs.mkdirSync( path.join( stateDir, 'packuments' ), { recursive: true } );
	fs.mkdirSync( path.join( stateDir, 'tarballs' ), { recursive: true } );

	/** @type {Map<string, Object>} Packuments changed by this fixture. */
	const local = new Map();
	/** @type {Map<string, Promise<?Object>>} Filtered public packuments. */
	const publicPackuments = new Map();
	/** @type {Map<string, Promise<?Buffer>>} Snapshot reads in flight. */
	const inFlight = new Map();
	const requests = [];
	const uploads = [];
	const snapshotMisses = [];
	let faults = [];
	let publishesSinceFaults = 0;

	for ( const file of fs.readdirSync(
		path.join( stateDir, 'packuments' )
	) ) {
		const doc = JSON.parse(
			fs.readFileSync( path.join( stateDir, 'packuments', file ), 'utf8' )
		);
		local.set( doc.name, doc );
	}

	/**
	 * Reads a public registry response through the snapshot.
	 *
	 * @param {string} kind    `packuments` or `tarballs`.
	 * @param {string} key     Relative snapshot path.
	 * @param {string} urlPath Public registry path.
	 *
	 * @return {Promise<?Buffer>} Response body, or null for a 404.
	 */
	function readSnapshot( kind, key, urlPath ) {
		const file = path.join( snapshotDir, kind, key );
		if ( fs.existsSync( file ) ) {
			return Promise.resolve( fs.readFileSync( file ) );
		}
		if ( fs.existsSync( `${ file }.404` ) ) {
			return Promise.resolve( null );
		}
		if ( inFlight.has( file ) ) {
			return inFlight.get( file );
		}
		if ( offline ) {
			return Promise.reject(
				new Error( `${ urlPath } is not in the snapshot.` )
			);
		}
		const promise = ( async () => {
			snapshotMisses.push( urlPath );
			const response = await fetch( upstream + urlPath, {
				method: 'GET',
				headers: {
					accept: kind === 'packuments' ? 'application/json' : '*/*',
					'user-agent': 'gutenberg-npm-release-rehearsal',
				},
			} );
			fs.mkdirSync( path.dirname( file ), { recursive: true } );
			if ( response.status === 404 ) {
				fs.writeFileSync( `${ file }.404`, '' );
				return null;
			}
			if ( ! response.ok ) {
				throw new Error(
					`GET ${ upstream }${ urlPath } returned ${ response.status }.`
				);
			}
			const body = Buffer.from( await response.arrayBuffer() );
			const temporary = `${ file }.${ process.pid }.tmp`;
			fs.writeFileSync( temporary, body );
			fs.renameSync( temporary, file );
			return body;
		} )().finally( () => inFlight.delete( file ) );
		inFlight.set( file, promise );
		return promise;
	}

	/**
	 * Returns a public packument as of the fixed time with tarball URLs that
	 * point at the fixture.
	 *
	 * @param {string} name Package name.
	 *
	 * @return {Promise<?Object>} Packument, or null when absent.
	 */
	function getPublicPackument( name ) {
		if ( ! publicPackuments.has( name ) ) {
			publicPackuments.set(
				name,
				readSnapshot(
					'packuments',
					`${ encodeURIComponent( name ) }.json`,
					`/${ name.replace( '/', '%2f' ) }`
				).then( ( body ) =>
					body ? asOfFixedTime( JSON.parse( body ) ) : null
				)
			);
		}
		return publicPackuments.get( name );
	}

	/**
	 * Hides versions published after the fixed time and points tarballs here.
	 *
	 * A dist-tag whose version is hidden is removed, except `latest`, which
	 * moves to the highest remaining stable version.
	 *
	 * @param {Object} doc Public packument.
	 *
	 * @return {Object} Filtered packument.
	 */
	function asOfFixedTime( doc ) {
		doc.versions ??= {};
		doc.time ??= {};
		doc[ 'dist-tags' ] ??= {};
		for ( const version of Object.keys( doc.versions ) ) {
			const published = Date.parse( doc.time[ version ] );
			if ( published > fixedMs ) {
				delete doc.versions[ version ];
				delete doc.time[ version ];
			}
		}
		for ( const [ tag, version ] of Object.entries( doc[ 'dist-tags' ] ) ) {
			if ( ! doc.versions[ version ] ) {
				delete doc[ 'dist-tags' ][ tag ];
			}
		}
		if ( ! doc[ 'dist-tags' ].latest ) {
			const latest = maxStable( Object.keys( doc.versions ) );
			if ( latest ) {
				doc[ 'dist-tags' ].latest = latest;
			}
		}
		for ( const manifest of Object.values( doc.versions ) ) {
			if ( manifest.dist?.tarball ) {
				manifest.dist.tarball = manifest.dist.tarball.replace(
					/^https?:\/\/registry\.npmjs\.org\//,
					base
				);
			}
		}
		return doc;
	}

	/**
	 * Returns the packument the fixture serves.
	 *
	 * @param {string} name Package name.
	 *
	 * @return {Promise<?Object>} Packument, or null.
	 */
	async function getPackument( name ) {
		return local.get( name ) ?? ( await getPublicPackument( name ) );
	}

	/**
	 * Returns a packument the fixture can change, copying the public one.
	 *
	 * @param {string} name Package name.
	 *
	 * @return {Promise<Object>} Local packument.
	 */
	async function ensureLocal( name ) {
		if ( ! local.has( name ) ) {
			const publicDoc = await getPublicPackument( name );
			local.set(
				name,
				publicDoc
					? structuredClone( publicDoc )
					: {
							_id: name,
							name,
							'dist-tags': {},
							versions: {},
							time: {},
						}
			);
		}
		return local.get( name );
	}

	/**
	 * Saves a local packument.
	 *
	 * @param {Object} doc Packument.
	 */
	function persist( doc ) {
		fs.writeFileSync(
			path.join(
				stateDir,
				'packuments',
				`${ encodeURIComponent( doc.name ) }.json`
			),
			JSON.stringify( doc )
		);
	}

	/**
	 * Returns the fault that applies to a publish, consuming one use.
	 *
	 * @param {string} name Package name.
	 *
	 * @return {?PublishFault} Fault.
	 */
	function takeFault( name ) {
		const fault = faults.find(
			( candidate ) =>
				( candidate.times ?? Infinity ) > 0 &&
				publishesSinceFaults >= ( candidate.after ?? 0 ) &&
				( ! candidate.names || candidate.names.includes( name ) )
		);
		if ( fault ) {
			fault.times = ( fault.times ?? Infinity ) - 1;
		}
		return fault ?? null;
	}

	const isAuthorized = ( request ) =>
		request.headers.authorization === `Bearer ${ token }`;

	const server = http.createServer( async ( request, response ) => {
		const entry = {
			seq: requests.length + 1,
			method: request.method,
			path: request.url,
		};
		requests.push( entry );
		const send = ( status, body, headers = {} ) => {
			entry.status = status;
			const payload = Buffer.isBuffer( body )
				? body
				: Buffer.from( JSON.stringify( body ) );
			response.writeHead( status, {
				'content-type': Buffer.isBuffer( body )
					? 'application/octet-stream'
					: 'application/json',
				'content-length': payload.length,
				...headers,
			} );
			response.end( payload );
		};
		try {
			await route( request, entry, send );
		} catch ( error ) {
			entry.error = error.message;
			if ( ! response.headersSent && ! response.destroyed ) {
				send( 500, { error: error.message } );
			}
		}
	} );

	/**
	 * Handles one request.
	 *
	 * @param {http.IncomingMessage}                                     request Request.
	 * @param {Object}                                                   entry   Request log entry.
	 * @param {(status: number, body: Object, headers?: Object) => void} send    Response writer.
	 */
	async function route( request, entry, send ) {
		const { pathname } = new URL( request.url, base );
		const method = request.method;

		if ( pathname === '/-/ping' ) {
			return send( 200, {} );
		}
		if ( pathname === '/-/whoami' ) {
			return isAuthorized( request )
				? send( 200, { username } )
				: send( 401, { error: 'Unauthorized' } );
		}
		if ( pathname.startsWith( '/-/npm/v1/security/' ) ) {
			// Answer audits locally with no advisories.
			await readBody( request );
			return send( 200, {} );
		}

		const distTagMatch =
			/^\/-\/package\/(.+?)\/dist-tags(?:\/([^/]+))?$/.exec( pathname );
		if ( distTagMatch ) {
			const name = decodeURIComponent( distTagMatch[ 1 ] );
			const tag = distTagMatch[ 2 ]
				? decodeURIComponent( distTagMatch[ 2 ] )
				: null;
			if ( method === 'GET' ) {
				const doc = await getPackument( name );
				return doc
					? send( 200, doc[ 'dist-tags' ] )
					: send( 404, { error: 'Not found' } );
			}
			if ( ! isAuthorized( request ) ) {
				return send( 401, { error: 'Unauthorized' } );
			}
			const doc = await ensureLocal( name );
			if ( method === 'PUT' && tag ) {
				const version = JSON.parse(
					( await readBody( request ) ).toString()
				);
				if ( ! doc.versions[ version ] ) {
					return send( 404, {
						error: `${ name }@${ version } not found`,
					} );
				}
				doc[ 'dist-tags' ][ tag ] = version;
				entry.note = `dist-tag ${ tag } -> ${ version }`;
				persist( doc );
				return send( 201, { ok: true } );
			}
			if ( method === 'DELETE' && tag ) {
				delete doc[ 'dist-tags' ][ tag ];
				entry.note = `dist-tag ${ tag } removed`;
				persist( doc );
				return send( 200, { ok: true } );
			}
			return send( 405, { error: 'Method not allowed' } );
		}

		const tarballMatch = /^\/((?:@[^/]+\/)?[^/]+)\/-\/([^/]+\.tgz)$/.exec(
			pathname
		);
		if ( tarballMatch ) {
			if ( method !== 'GET' ) {
				return send( 405, { error: 'Method not allowed' } );
			}
			const relative = `${ tarballMatch[ 1 ] }/-/${ tarballMatch[ 2 ] }`;
			const localFile = path.join( stateDir, 'tarballs', relative );
			if ( fs.existsSync( localFile ) ) {
				return send( 200, fs.readFileSync( localFile ) );
			}
			const body = await readSnapshot(
				'tarballs',
				relative,
				`/${ relative }`
			);
			return body
				? send( 200, body )
				: send( 404, { error: 'Not found' } );
		}

		const name = decodeURIComponent( pathname.slice( 1 ) );
		if ( ! NAME.test( name ) ) {
			entry.note = 'unhandled';
			return send( 404, { error: 'Not found' } );
		}
		if ( method === 'GET' ) {
			const doc = await getPackument( name );
			return doc ? send( 200, doc ) : send( 404, { error: 'Not found' } );
		}
		if ( method === 'PUT' ) {
			if ( ! isAuthorized( request ) ) {
				return send( 401, { error: 'Unauthorized' } );
			}
			return publish( name, request, entry, send );
		}
		entry.note = 'unhandled';
		return send( 405, { error: 'Method not allowed' } );
	}

	/**
	 * Stores one published version.
	 *
	 * @param {string}                                                   name    Package name.
	 * @param {http.IncomingMessage}                                     request Request.
	 * @param {Object}                                                   entry   Request log entry.
	 * @param {(status: number, body: Object, headers?: Object) => void} send    Response writer.
	 */
	async function publish( name, request, entry, send ) {
		const body = JSON.parse( ( await readBody( request ) ).toString() );
		const versions = Object.keys( body.versions ?? {} );
		if ( body.name !== name || versions.length !== 1 ) {
			return send( 400, {
				error: 'Expected one version of one package',
			} );
		}
		const [ version ] = versions;
		const manifest = body.versions[ version ];
		entry.note = `publish ${ name }@${ version }`;
		const doc = await ensureLocal( name );
		if ( doc.versions[ version ] ) {
			return send( 403, {
				error: `You cannot publish over the previously published versions: ${ version }.`,
			} );
		}
		const fault = takeFault( name );
		if ( fault?.action === 'fail' ) {
			entry.fault = 'fail';
			return send( 500, { error: 'Rehearsal fault: upload rejected' } );
		}
		const [ attachment ] = Object.values( body._attachments ?? {} );
		if ( ! attachment?.data ) {
			return send( 400, { error: 'Missing tarball attachment' } );
		}
		const tarball = Buffer.from( attachment.data, 'base64' );
		const shasum = crypto
			.createHash( 'sha1' )
			.update( tarball )
			.digest( 'hex' );
		const integrity = `sha512-${ crypto
			.createHash( 'sha512' )
			.update( tarball )
			.digest( 'base64' ) }`;
		if (
			( manifest.dist?.shasum && manifest.dist.shasum !== shasum ) ||
			( manifest.dist?.integrity &&
				manifest.dist.integrity !== integrity )
		) {
			return send( 400, { error: 'Tarball checksum mismatch' } );
		}
		const relative = `${ name }/-/${ name.split( '/' ).pop() }-${ version }.tgz`;
		const file = path.join( stateDir, 'tarballs', relative );
		fs.mkdirSync( path.dirname( file ), { recursive: true } );
		fs.writeFileSync( file, tarball );
		manifest.dist = {
			...manifest.dist,
			shasum,
			integrity,
			tarball: base + relative,
		};
		doc.versions[ version ] = manifest;
		doc.time[ version ] = fixedTime;
		doc.time.created ??= fixedTime;
		doc.time.modified = fixedTime;
		for ( const [ tag, tagVersion ] of Object.entries(
			body[ 'dist-tags' ] ?? {}
		) ) {
			doc[ 'dist-tags' ][ tag ] = tagVersion;
		}
		persist( doc );
		publishesSinceFaults++;
		uploads.push( {
			seq: uploads.length + 1,
			name,
			version,
			gitHead: manifest.gitHead ?? null,
			distTags: body[ 'dist-tags' ] ?? {},
			access: body.access ?? null,
			integrity,
			size: tarball.length,
			tarball: path.join( 'tarballs', relative ),
			responseDropped: fault?.action === 'drop',
		} );
		if ( fault?.action === 'drop' ) {
			entry.fault = 'drop';
			entry.status = 'dropped';
			request.socket.destroy();
			return;
		}
		return send( 201, { ok: true } );
	}

	await new Promise( ( resolve, reject ) => {
		server.once( 'error', reject );
		server.listen( port, host, resolve );
	} );
	// Known once the server listens, so port 0 works.
	const base = `http://${ host }:${ server.address().port }/`;

	return {
		url: base,
		requests,
		uploads,
		snapshotMisses,
		getPackument,
		/**
		 * Replaces the publish faults.
		 *
		 * @param {PublishFault[]} list Faults.
		 */
		setFaults( list ) {
			faults = list.map( ( fault ) => ( { ...fault } ) );
			publishesSinceFaults = 0;
		},
		/**
		 * Adds a version without a tarball, as if another release published it.
		 *
		 * @param {string}                 name                Package name.
		 * @param {string}                 version             Version.
		 * @param {Object}                 metadata            Metadata.
		 * @param {string}                 metadata.gitHead    Recorded commit.
		 * @param {Object<string, string>} [metadata.distTags] Dist-tags to point at it.
		 */
		async seedVersion( name, version, { gitHead, distTags = {} } ) {
			const doc = await ensureLocal( name );
			doc.versions[ version ] = {
				name,
				version,
				gitHead,
				dist: { tarball: `${ base }seeded-without-tarball.tgz` },
			};
			doc.time[ version ] = fixedTime;
			Object.assign( doc[ 'dist-tags' ], distTags );
			persist( doc );
		},
		/**
		 * Summarizes the packages this fixture changed.
		 *
		 * @return {Object} Package name to dist-tags and local versions.
		 */
		localState() {
			const uploadedVersions = new Map();
			for ( const upload of uploads ) {
				if ( ! uploadedVersions.has( upload.name ) ) {
					uploadedVersions.set( upload.name, [] );
				}
				uploadedVersions.get( upload.name ).push( upload.version );
			}
			return Object.fromEntries(
				[ ...local.values() ]
					.sort( ( a, b ) => a.name.localeCompare( b.name ) )
					.map( ( doc ) => [
						doc.name,
						{
							distTags: doc[ 'dist-tags' ],
							versions: Object.fromEntries(
								( uploadedVersions.get( doc.name ) ?? [] )
									.sort( compare )
									.map( ( version ) => [
										version,
										{
											gitHead:
												doc.versions[ version ]
													?.gitHead ?? null,
										},
									] )
							),
						},
					] )
			);
		},
		async close() {
			server.closeAllConnections();
			await new Promise( ( resolve ) => server.close( resolve ) );
		},
	};
}

/**
 * Reads a request body.
 *
 * @param {http.IncomingMessage} request Request.
 *
 * @return {Promise<Buffer>} Body.
 */
async function readBody( request ) {
	const chunks = [];
	for await ( const chunk of request ) {
		chunks.push( chunk );
	}
	return Buffer.concat( chunks );
}
