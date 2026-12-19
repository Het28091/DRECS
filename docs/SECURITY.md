# Validation, Security and Operational Limits

This document describes implemented controls and known boundaries of the local demonstration. It is not a security certification or a claim that all vulnerabilities have been eliminated.

See the [security operations guide](SECURITY_OPERATIONS.md) for current deployment requirements, operator commands and remaining risks. The [scored security review](SECURITY_REVIEW.md) records the original findings.

## Input handling

Validation is enforced by Zod at API boundaries and by Mongoose schemas and indexes at persistence boundaries. Browser checks provide immediate feedback but do not replace API validation.

| Input | Control |
| --- | --- |
| Names, descriptions, notes | Bounded strings; selected plain-text fields strip tags/control characters and are checked after normalization |
| Email | Trimmed, lowercased, validated format and bounded length |
| Registration password | At least 8 characters locally or 15 in production, uppercase/lowercase/digit/special character; at most 72 UTF-8 bytes for bcrypt; not trimmed |
| Coordinates | Numeric latitude/longitude with geographic bounds; paired values; blanks/null/booleans do not silently become zero |
| Shelter occupancy | Integer bounds and occupancy no greater than capacity |
| Contact details | International numbering plan validation and placeholder checks, or a normalized email where allowed |
| Stock movement | Positive bounded integers, valid references and required explanations for applicable operations |
| Identifiers | ObjectId/UUID validation for applicable route/body references and retry keys |
| Image references | At most five HTTPS URLs without embedded credentials |
| Query parameters | Single string values, bounded lengths, valid parameter names; operator-shaped/nested query input rejected |
| Search patterns | User search text escaped before constructing regular expressions |
| AI input | Question at most 1,000 characters; at most six alternating history messages; strict object shape |

Writes with a body require JSON and are limited to 64 KB. Strict schemas reject unexpected properties. Validation errors return controlled responses; malformed data and conflicts do not expose stack traces to clients. HTML stripping is normalization, not a general-purpose XSS sanitizer. React text rendering and appropriate escaping at map HTML boundaries remain necessary. Chat output is never injected as HTML.

## Access control

- The server verifies signed sessions and reads active state, role and session version from MongoDB. HTTP and Socket.IO require cookies. Sessions last at most one hour for management and eight hours otherwise. Browser sessions use HttpOnly, SameSite=Strict cookies. Production adds Secure and the __Host- prefix.
- Public registration cannot assign privileged roles. Development automatically provisions two public demo accounts only when no users exist. Production rejects databases containing marked demo accounts.
- Management endpoints require authority/admin roles; account administration requires admin.
- Record-level ownership protects offers, private messages and notifications.
- Report visibility is enforced server-side, including pending/rejected reports and map data.
- Socket room identities come from server-validated account data, not client-provided room names.
- Logout and administrative account changes increment the session version and disconnect the account’s local sockets. Logout affects all devices. Expiry also closes sockets.

## Data integrity

MongoDB transactions, optimistic concurrency, unique indexes and retry keys protect the implemented supply and coordination operations. Integration tests cover concurrent stock reservation, partial receipt, rollback and duplicate requests. Report resolution and offer/message writes coordinate through the incident document to avoid accepting work after closure. Historical records are not silently deleted or marked complete.

The stock ledger records supply movements; it is not an immutable, cryptographically verified audit system. Existing source quantity edits are not a full accounting adjustment ledger. Production quantity adjustments require a reason and a signed event. Database backups, retention policy and disaster recovery are operational responsibilities outside this demonstration.

## AI and external services

The Gemini key stays in `server/.env`. Requests use Google's API-key header; the credential is never sent to the browser. Chat sends only user-entered conversation content and fixed system instructions, not database records. The assistant has no tools to modify the system. Provider diagnostics are not returned verbatim.

Limits are six requests per account per minute, one concurrent request per account, 60 requests per process per minute and four concurrent requests globally. This in-memory limiter is appropriate only for the current single-process local setup. It resets on restart and is not a shared distributed quota system. Provider limits apply independently.

Prompt instructions guide topic, brevity and safety, but cannot guarantee correctness or prevent every adversarial prompt. Incomplete or overlong responses fail explicitly. No canned disaster advice is substituted when Gemini is unavailable.

Map tiles are fetched by the browser. Place queries are sent through the server to Nominatim. Browser geolocation is permission-based. Provider availability, quotas and data policies apply; consult their official documentation before using real sensitive data.

## OWASP Top 10 2025

This review follows the [OWASP Top 10 for 2025](https://owasp.org/Top10/2025/). Each row identifies a control in this repository and an additional check for deployment. It does not certify the app for emergency operations.

| Risk | Implemented controls | Before release |
| --- | --- | --- |
| A01 Broken access control | Active-account, role, ownership and session-version checks in HTTP and socket handlers. Cookie writes require the configured origin. | Independently review access for every role and test revocation across replicas. |
| A02 Security misconfiguration | Helmet, restrictive origins, no-store API responses, nonce-based client script policy, HTTPS production origin and provider checks. | Enforce TLS at the edge, review proxy trust, scope cookies to the API host and check response headers in staging. |
| A03 Software supply chain failures | Lockfiles, dependency updates and removal of unused packages. | Require reviewed lockfile changes, dependency monitoring, reproducible builds and release provenance. |
| A04 Cryptographic failures | HS256 algorithm restriction, production secret checks, bcrypt cost 12 for new passwords and HttpOnly cookies. | Generate a unique high-entropy key in a secret manager, rotate legacy keys and enforce database TLS and encrypted backups. |
| A05 Injection | Zod input schemas, query guard, bounded numeric map parameters and text-only Leaflet facility content. | Review all new query builders and HTML insertion points. |
| A06 Insecure design | Incident decisions are independent of volunteer actions. Stock changes use transactional checks. Search has bounded work and caching. | Model misuse of reporting, coordination and stock flows. Test peak traffic, shared networks and provider outages. |
| A07 Authentication failures | Rate limits for registration and failed authentication, session expiry, all-device logout and revocation on admin changes. | Exercise production MFA enrollment, recovery and shared account-level abuse controls. |
| A08 Software or data integrity failures | JWT verification, validated map responses, transaction and retry safeguards for supply workflows. | Verify release artifacts, enforce database permissions and reconcile stock with independent records. |
| A09 Security logging and alerting failures | Structured HTTP events for denied requests and server errors avoid raw URLs, credentials and request bodies. | Forward redacted logs to protected storage, define retention and test alerts for abnormal denials, errors and privileged changes. |
| A10 Mishandling of exceptional conditions | Central error handler, provider timeouts, bounded map reads and explicit service-unavailable responses. | Exercise database failover, provider failures, backup restoration and incident response drills. |

## Release checklist

1. Use Node 24 and run `npm ci`, `npm audit` and `npm run build` in both directories. In server also run `npm test` and `npm run test:integration`. Both packages must be installed for socket integration coverage. Never deploy the preview scripts or sample credentials.
2. Use a replica set with least-privilege credentials. Verify indexes, migration rollback and recovery from an encrypted backup using a separate environment.
3. Follow [agency setup and operator enrollment](SECURITY_OPERATIONS.md) first. Configure the server with `NODE_ENV=production`, a strong `JWT_SECRET`, an explicit short `JWT_EXPIRES_IN` and an exact HTTPS `CLIENT_URL` without a trailing slash. Rotate the previous signing key during this migration to invalidate old bearer credentials. Build the client with matching HTTPS API and socket URLs on the same site. Test login, reload, socket delivery and logout from two devices.
4. Set a reviewed HTTPS `OVERPASS_URL` for operational use. Western India directory queries stay on the API server when the bundled snapshot is available. Outside coverage or when the file cannot load, the default VK Maps Overpass service receives the approximate search area rounded at the centre to three decimal places. Device coordinates first reach the app server. No account credentials are forwarded to the map provider. Searches share an in-memory cache. Review location privacy, provider terms, data residency and availability before using real locations. Use a dedicated provider or local data service for emergency operations.
5. Configure shared rate limiting and a Socket.IO adapter before scaling beyond one process. Verify client IP handling behind the actual proxy. Monitor delivery latency, denied requests and upstream failures. Confirm that incident reporting works during map or AI outages.
6. Complete independent security and privacy review, load tests and operational sign-off. Input validation alone cannot verify identities, qualifications, reported events, or service availability.

## Repository hygiene

Do not commit `.env`, credentials, database exports, dependency folders or build output. Templates contain placeholders only. Preview passwords are public credentials for a disposable local fixture, not production credentials. Report a security issue privately to the repository owner without including live secrets in public issues.
