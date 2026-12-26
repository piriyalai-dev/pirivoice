# Shared backend practices

## HTTP contracts and partial updates

Keep SQL, business logic, and transactions in services. Routers handle dependency injection,
HTTP errors, and response models. FastAPI can return HTTP 200 while silently dropping fields
outside `response_model`. Update the service result, any router-built dictionary, and every
response model that exposes it. Verify the field and value through HTTP with the real route.

Use Pydantic v2's `model_dump(exclude_unset=True)` for PATCH. Omitted fields keep their old
value. Explicit `null` follows the field's contract. Build `SET` clauses from known model
fields and pass all values as bound parameters. Exercise an omitted field and an explicit
update in tests.

## Dynamic SQL and asyncpg types

Build each SQL fragment and its parameters together. `$1` starts a fresh sequence per query,
including separate count and page queries. Placeholder indexes must cover `1..len(params)`.
Repeated occurrences of the same placeholder count once and must use the same data type.
For generated SQL, verify a query with every optional filter and one with none. Cast bound
parameters when SQL cannot infer their types, such as in a standalone `SELECT` expression.

Check the current DDL before choosing Python parameter types. Use `date` for `DATE`, a naive
`datetime` in the project's stored time convention for `timestamp`, and an aware `datetime`
for `timestamptz`. Decode `jsonb` when the connection returns a string and validate its shape
before using it. Use the project's money rules for `NUMERIC` values returned as `Decimal`.

## Transactions and audit

Keep multi-statement writes and their required audit records on one connection in the same
transaction. Pass the caller's `conn` into helpers used inside that transaction. Reacquiring
from the pool can exhaust the pool and puts the helper outside the caller's transaction.
Protect read-before-write decisions with the appropriate row lock or atomic SQL statement.
When several paths lock the same resources, take the locks in the same order.

If a PostgreSQL error is expected and the caller needs to continue, wrap the failing statement
in a nested `conn.transaction()` and catch the specific database exception outside that block.
The savepoint rolls back before the next statement runs. Verify atomicity with a failure after
the first write and assert persisted state and audit records independently of the service.

## Schema changes for existing databases

Check the bootstrap DDL and migration history. `CREATE TABLE IF NOT EXISTS` leaves existing
tables as they are. Add a migration through the repo's runner, and create indexes or constraints
after the columns they reference exist. Keep already applied migrations intact. Verify both
a fresh database and an upgrade from the previous table shape with existing rows. Follow the
local rules for migration paths, locking, and test fixture cleanup.

## Bangkok calendar ranges

When a date filter represents Bangkok days, turn the start date and the day after the inclusive
end date into Bangkok midnight boundaries. For a `timestamptz` comparison, use `>= start` and
`< end_exclusive` with aware datetimes, or explicitly construct those instants in SQL with
`AT TIME ZONE 'Asia/Bangkok'`. An implicit cast from `date` uses the database session time
zone. Verify a row just before the day starts, one at the boundary, and one at the exclusive end.
