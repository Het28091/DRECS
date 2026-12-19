# Security operations and deployment boundaries

## Current status

The local demonstration uses synthetic records and public fixture passwords. Keep it on a trusted computer. No production credentials, agency data, alert destinations or backup systems are supplied. Sessions from earlier builds expire when the new session issuer and audience checks take effect. A missing or weak development signing key may cause the server to use a temporary random key until restart.

The [initial assessment](SECURITY_REVIEW.md) predates these changes. The controls below have local test evidence. Independent acceptance and live infrastructure verification remain open.

| Risk | Implemented control | Remaining verification |
|---|---|---|
| Disclosure | Other members see an approved report's category, status, severity, timestamps and approximate area. Their responses omit identifying details, free text, images, exact addresses and staff notes. The owner has their own details. Management sees internal records. Inventory storage coordinates and allocations are restricted. | Check whether even approximate locations are appropriate for each region. A rounded position can still identify a household in sparsely populated areas. Review shelter addresses before publication. |
| Agency boundaries | One agency per deployment, bound to one origin and database. Signed sessions check issuer and audience. The demo initializer and reset reject a bound production database. | Use separate credentials, networks, keys and database permissions. All managers within one agency still have agency-wide scope. |
| Authentication | Production invitations, encrypted TOTP secrets, atomic one-use checks, short administrative reauthentication window, session versioning and a shared login attempt counter. Production sockets carry invalidations and recheck account state every 15 seconds. | Review operator identity, require secure invitation delivery, practice recovery and review dormant staff accounts. TOTP does not resist every form of phishing. |
| Monitoring | Signed production events with persistent delivery retries. Transactions link account changes and manual quantity adjustments to audit records. | Independently protect the collector and test paging, log integrity, access controls, retention and outage handling. |
| Availability | Incident, map and admin user pages use at most 100 results per API call. Provider responses are bounded and time-limited. | The UI still combines pages in memory. Exercise large workloads, shared networks, other list endpoints, upstream outages and failover. |
| Dependency and data integrity | Locked dependencies, snapshot checksum validation, GitHub workflow for tests, builds, audits, package inventories and checksums, plus Dependabot configuration. | Enable required checks, review updates, archive inventories and sign release artifacts. The hosted workflow has not been executed here. |

## Production configuration

Use one independent installation per agency. Use a clean MongoDB replica set with TLS certificate verification, a dedicated least-privilege user and database name `drecs_<AGENCY_ID>`. The agency ID starts with a lowercase letter and uses 2–32 lowercase letters, digits or underscores. The reserved development ID is `local`. Do not repurpose a demo database. Existing unverified accounts require a separate identity-verified migration.

Supply secrets through a protected runtime secret manager. Set `NODE_ENV=production`, `AGENCY_ID`, `MONGODB_URI`, `CLIENT_URL`, `JWT_SECRET`, `MFA_KEY`, `AUDIT_KEY` and `SECURITY_WEBHOOK`. Generate three independent random 32-byte keys encoded as 64 hexadecimal characters. Protect backups of the encryption key separately from database backups. Changing the signing key ends sessions. Re-enroll factors during a controlled MFA key rotation and drain pending events before rotating the audit key.

Serve the API and Socket.IO via a same-host HTTPS reverse proxy to loopback. Disable direct external access to the Node process. Overwrite incoming forwarded headers, set `X-Forwarded-Proto` to `https`, set `X-Forwarded-For` from the actual client address, support WebSocket upgrades and reject untrusted hosts. Keep the client and API on the same site. Configure the exact HTTPS client origin without a trailing slash. Build the client with matching HTTPS `NEXT_PUBLIC_API_URL` ending in `/api` and `NEXT_PUBLIC_SOCKET_URL`. Verify cookie flags, origin enforcement and client IPs in staging.

## Operator workflow

Run these commands in the server directory on a restricted production terminal after building. The operator is a trusted system administrator. Never record a terminal session that displays an invitation or setup key.

1. Run `npm run operator -- init` once to bind the database. Start the API and client.
2. Verify the applicant through your agency process. Run `npm run operator -- invite user@example.org`. Deliver the 30-minute, single-use registration code only to the intended mailbox. The application does not send mail. Reissuing a code replaces the old one.
3. The recipient selects **Agency registration code** during registration and uses a password of at least 15 characters within the 72-byte limit. Accounts begin as citizens.
4. For the first verified administrator, run `npm run operator -- bootstrap user@example.org` once. Transfer the displayed setup key privately to the verified owner. Configure time-based codes with six digits and a 30-second interval. Use **Authenticator code** at sign-in.
5. For additional managers, run `npm run operator -- enroll user@example.org`. Confirm that the owner can sign in with the factor. A recently authenticated administrator can then assign authority or admin privileges. Role and status changes require a sign-in within five minutes.
6. For a lost authenticator, independently verify the owner before running `npm run operator -- rotate user@example.org`. Rotation revokes previous sessions and replaces the factor. For a compromised password, disable the account and follow the agency recovery process. Rotation alone does not change a password.

After 90 days without a successful staff sign-in or factor enrollment, production management access requires identity verification and operator rotation. The application enforces ten login attempts per email per 15-minute bucket across processes. Successful sign-in clears that bucket. Keep an independent edge rate limit and monitor lockouts. Before adding replicas, coordinate process-local provider limits and Socket.IO events.

## Monitoring and recovery

The HTTPS collector receives JSON signed with HMAC-SHA256 in `X-DRECS-Signature` over the exact request bytes. Verify the signature with the hex-decoded audit key, deduplicate event IDs, validate agency identity and acknowledge only after durable storage. Monitor denials, repeated errors, role changes, abnormal adjustments and the pending queue. Failed delivery retries after a minute. Successfully forwarded records have a 90-day local TTL. The local database cannot guarantee immutable retention. Protect external copies against modification or deletion. General HTTP completion logging is best effort.

Keep authentication secrets, message bodies, contact details and coordinates out of telemetry. Address searches use JSON request bodies. A map provider still receives place queries and approximate service search centres. Gemini receives conversation text. Common contact patterns and credential formats are blocked before transmission, but filtering is incomplete. Review provider terms, data residency, deletion and retention before real use.

Before launch, run the checks in [SECURITY.md](SECURITY.md), verify notifications and revocation across devices, test the collector with a simulated outage, and restore encrypted backups in isolation. Record recovery time, recovery point, inventory reconciliation and incident ownership checks. Conduct an independent review against [OWASP ASVS](https://asvs.owasp.org/). See also [OWASP MFA guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html) and [logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).
