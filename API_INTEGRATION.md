# TypeSafe Jev integration

Verified against the official TypeSafe documentation on 2026-12-20:

- [Introduction](https://docs.typesafe.ai/introduction)
- [Quick start](https://docs.typesafe.ai/introduction/quickstart)
- [Choice](https://docs.typesafe.ai/primitives/choice)
- [System One API / OpenAPI](https://docs.typesafe.ai/api/system-one)
- [Request rules and errors](https://docs.typesafe.ai/api/errors)

The officially documented JavaScript SDK is `@typesafe-ai/sdk` (`TypeSafeClient.systemOne`). This application uses the equally documented HTTP endpoint with native server-side `fetch`, keeping explicit control over cancellation, timeout and retries without hidden SDK retries.

```http
POST https://api.typesafe.ai/v1/systemone
Authorization: Bearer <JEV_API_KEY>
Content-Type: application/json
```

The body is `{ model: "jev-latest", state: DrivingState, questions: { driving_action: { type: "choice", instructions: "...", criteria: { ACCELERATE: "...", MAINTAIN: "...", BRAKE: "...", CHANGE_LANE_LEFT: "...", CHANGE_LANE_RIGHT: "..." } } } }`.

The documented response is `{ model, answers: { driving_action: { type: "choice", choice, confidence, probabilities } }, usage: { input_tokens, output_tokens } }`. The adapter requires all five probability keys, values in [0,1], an approximately unit sum, an allowed action and a Jev model name. Confidence is distinct from the selected action's probability. Both are preserved in the decision record; the UI displays confidence. No generated rationale is invented.

One Choice question avoids contradictory independent commands. `ACCELERATE` targets the road limit; `MAINTAIN` holds speed at acceptance; lane actions request exactly one adjacent lane. The server adds `environment.brakingDistance` and `environment.stopForSignal` to validated telemetry so a distant red is distinct from a stop that's due. `BRAKE` normally lowers the target by 5 m/s; on a clear approach to a red signal it instead tracks the deceleration needed to stop 1.5 m before the painted line. The independent safety check still runs on every physical step.

The official documented body limit is 32 MiB, nesting is limited to 64 levels, and numeric fields must be finite. This route imposes a much smaller 12 KB telemetry limit and a strict Zod schema. Browser clients cannot provide arbitrary instructions, providers or credentials. Redirects are forbidden and the configured endpoint is allowlisted to TypeSafe. Authorization headers and provider error bodies are never logged or returned. Structured logs contain only request/session IDs, actions, model, latency, status and error codes.

The API docs list 400, 401, 413, 415, 422, 429 and 529 errors. 429 means a rate limit; 529 means provider overload. Numeric account rate/concurrency quotas are not published on the inspected pages and must be confirmed for the account. The application does not assume a numeric provider quota. It sends at most one concurrent browser request, normally one per second, with a 750 ms minimum event interval. A server process allows at most two concurrent calls and a 350 ms admission interval to handle lifecycle races. This is not a shared distributed quota system.

The browser backs off exponentially from 2 seconds to 30 seconds, and respects longer `Retry-After` values (bounded at five minutes). The upstream request times out at six seconds. A reply older than 3.5 wall-clock seconds, or more than 2.5 simulation seconds, cannot control the car. An accepted decision grants at most a 4.5-second control lease, invalidated immediately on a reported outage or pause. Retry never switches model/provider or substitutes a local AI answer.

At 2× speed the normal interval is 750 ms and the lease lasts at most 2.25 wall-clock seconds. Pause, restart, unmount and hidden-tab pause cancel requests without bypassing minimum spacing or provider retry deadlines. Failed or cancelled operations do not appear as successful Jev decisions. Late responses are fenced by scheduler generation and simulation session. Errors have visible statuses, while deterministic safety interventions have a separate UI label and log.

Run `npm run test:live` with the authorized `.env` to test the actual provider. Run `JEV_BROWSER_LIVE=1 npm run test:browser` for the integrated browser route. Offline unit and browser failure tests explicitly identify their mock transports.
