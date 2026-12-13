# Backend Coding Standards

Rules every implementation plan must follow when writing backend code. Keep to what an
agent cannot infer by reading the code. Delete what does not apply.

## Stack

- <!-- language, framework, build tool -->

## Style and naming

- <!-- imports, dependency injection, comments, naming -->

## Responses

- Responses reflect persisted state, never the request. After a create or update, build the response from what the database returned, so failed saves show up and generated ids, timestamps and defaults are not lost.
