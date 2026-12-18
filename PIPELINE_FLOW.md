# Enterprise 8-Role Sequential Pipeline Flow v4.0

## 1. Execution Flow & State Machine
Every project operates under a strict, non-blocking 8-role pipeline where tasks flow sequentially from conception to release readiness:
1. **Requirements (`requirements`)**: Defines user stories, edge cases, and verifiable Given/When/Then acceptance criteria in `SPEC.md`.
2. **Architect (`architect`)**: Designs clean module layouts, API contracts, and records ADRs in `ARCHITECTURE.md`.
3. **Developer (`developer`)**: Writes minimal, robust code meeting the spec and unit tests.
4. **Reviewer (`reviewer`)**: Conducts peer code review, flagging BLOCKER/MAJOR/MINOR issues without rewriting code.
5. **Tester (`tester`)**: Executes test suites and exploratory checks, validating every acceptance criterion.
6. **Security (`security`)**: Scans for input validation flaws, dependency risks, and auth vulnerabilities.
7. **DevOps (`devops`)**: Packages application builds, configures environment variables, and verifies CI/CD pipeline green status.
8. **Docs (`docs`)**: Updates `README.md`, API references, and CHANGELOG entries.

## 2. Continuous Improvement Guarantee
As soon as `docs` completes a milestone, the Manager inspects the repository diff, analyzes remaining items in `ROADMAP.md`, and initiates the next pipeline cycle automatically.
