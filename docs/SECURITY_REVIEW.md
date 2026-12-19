# DRECS security review before remediation

> Historical baseline. See [current controls and remaining risks](SECURITY_OPERATIONS.md) for changes made after this assessment. The score has not been reassessed.

**19 December 2026 · 61/100 · Local demonstration with synthetic records only**

The highest risks for live use are exposure of reporter information, unrestricted geographic scope for management accounts and the absence of stronger identity checks for privileged users. Do not put unrelated organizations in one installation or use this build as the sole source of emergency assistance.

## Method and limits

This review covers the local Next.js client, Express API, Socket.IO sessions, MongoDB application logic, demo provisioning, maps, emergency directory, Gemini integration and dependency manifests. Evidence includes source inspection, local functional checks, production builds, 50 unit tests, 27 integration tests and npm audits of both packages. Both audits returned zero known vulnerabilities at review time. These checks cannot establish the absence of defects.

Each [OWASP Top 10:2025](https://owasp.org/Top10/2025/) category carries ten points. Zero means no demonstrated controls, five indicates partial coverage and ten requires independently verified operational controls. This is an engineering judgment for a proposed global deployment. OWASP does not assign this score. No penetration test, hosted infrastructure inspection, legal assessment, recovery exercise or independent certification was performed. Unverified deployment controls receive no credit. A release blocker overrides the total.

## Scorecard

| Category | Points | Evidence and remaining exposure |
|---|---:|---|
| A01 Broken access control | 6 | API role gates, ownership checks and account-specific socket rooms protect private workflows. Management has installation-wide scope. Approved incident responses carry identifying details. |
| A02 Security misconfiguration | 7 | Helmet, restricted origins, JSON write checks, production cookie settings and a nonce-based script policy are present. Inline styles remain allowed. Edge TLS, proxy trust and deployed headers need verification. |
| A03 Software supply chain failures | 7 | Lockfiles and clean audit results provide a baseline. Automated release gates, a software bill of materials and signed build provenance remain unverified. |
| A04 Cryptographic failures | 6 | bcrypt cost 12, fixed JWT algorithm and production secret validation are present. Key rotation, database transport, storage and backup encryption need operational evidence. |
| A05 Injection | 8 | Strict input schemas, query guards, bounded coordinates, escaped search patterns and text rendering reduce exposure. Continue regression tests for every map popup, external link and free-text field. |
| A06 Insecure design | 5 | Reporting quotas, human approval, independent incident resolution and transactional stock changes help. Shared-network throttling, external service availability and personal data handling remain concerns. |
| A07 Authentication failures | 6 | Expiring HttpOnly sessions, version-based revocation and failed-login limits are present. Privileged MFA, verified account ownership and recovery controls are missing. |
| A08 Software or data integrity failures | 6 | Transactions and retry keys protect stock and coordination operations. Source adjustments, external directory imports and emergency contact updates need stronger provenance and review. |
| A09 Security logging and alerting failures | 4 | Request events and selected administrative changes are recorded. Central alert delivery, tamper resistance, access reviews and tested incident response remain unverified. |
| A10 Mishandling of exceptional conditions | 6 | Validation errors are controlled and service lookup distinguishes failure from zero matches. Provider response limits, overload behavior and recovery require more evidence. |

## Release blockers

1. **High — protect incident reporters.** In `server/src/controllers/incidentController.ts`, the non-management response includes reporter ID and name, exact location and history notes. Approval makes reports visible to other signed-in members. A report can reveal a household or sensitive shelter location. Introduce an explicit public field list, separate internal notes and apply location precision rules by incident type. Verify with two unrelated accounts that list, detail, map and notification responses agree. Test both sensitive and intentionally public locations.
2. **High — separate agencies.** The role checks in `server/src/controllers/adminController.ts` and `server/src/routes/logisticsRoutes.ts` apply across the installation. Selecting a country only changes directory content. Define the owning organization for every protected record and scope reads, writes, aggregation and event delivery on the server. Require tests with two agencies, including role changes and any authorized cross-border coordination.
3. **High — strengthen operator identity.** Require MFA for administrators and authorities, verified enrollment and recovery, reauthentication for role changes and deactivation of dormant accounts. Keep the public development credentials in `server/src/config/demo.ts` isolated from real data. Verify that production startup rejects demo records and that revocation closes existing sessions across all replicas.
4. **High — demonstrate continuity.** Some incident and administration queries return whole lists. Rate limits, lookup capacity and socket disconnection are process-local. Paginate lists, bound geographic queries and upstream response sizes, coordinate limits across replicas and test shared networks. Rehearse provider outages, failover and restoration from encrypted backups. Record recovery objectives and measured results. A live London facility lookup failed once and a later provider check succeeded. The Western India snapshot does not provide worldwide offline coverage.

## Other work before handling personal data

- **Privacy and providers.** Review `server/src/routes/locationRoutes.ts`, `server/src/routes/facilities.ts` and `server/src/utils/disasterAssistant.ts`. Place searches can contain street addresses. Remote facility searches send rounded coordinates, map tiles disclose viewed areas and Gemini receives questions and short conversation history. Establish a retention schedule, minimize transmitted data, document processors and regional storage, and verify deletion and log redaction. Keep AI outside dispatch decisions. Review emergency numbers against official sources on a scheduled basis.
- **Browser, API and infrastructure.** Check `client/src/middleware.ts`, `server/src/index.ts`, `server/src/routes/index.ts` and `server/src/config/env.ts` against the actual HTTPS environment. Verify origin enforcement for HTTP and sockets, Secure host-only cookies, session expiry, database least privilege, managed secrets, backup encryption and tested rotation. Keep credentials, precise coordinates and message bodies out of telemetry.
- **Detection and accountability.** Extend `server/src/middleware/requestLogger.ts` with protected centralized collection. Review error paths for sensitive diagnostics. Alert on suspicious account changes, repeated access denials and unusual inventory changes. Assign an on-call owner and verify alert receipt during an exercise. Reconcile every manual stock adjustment to an actor and reason.
- **Build and data provenance.** Require automated tests and dependency checks on changes, review lockfile updates and record build artifacts and source data checksums. Verify directory freshness and support rollback of both application and data updates.

Use the [OWASP Application Security Verification Standard](https://asvs.owasp.org/) to build a traceable release checklist. Reassess each blocker with test evidence from the intended deployment before revising the score. See [implemented controls](SECURITY.md) for configuration details.
