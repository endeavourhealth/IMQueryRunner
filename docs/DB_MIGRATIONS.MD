# Database migrations

The `dataset` tables are defined in [server/db/mysql/datasetTables.ts](../server/db/mysql/datasetTables.ts). The app applies any new
migrations when it starts ([Drizzle option 4](https://orm.drizzle.team/docs/migrations)).

## Changing a table

1. Edit the table in `datasetTables.ts`.
2. Run `pnpm db:generate --name=<what_changed>`.
3. Read generated `server/db/migrations/<timestamp>_<name>/migration.sql`. The app runs it as written, so check for dropped
   columns and type changes that could lose data.
4. Commit the folder (`migration.sql` and `snapshot.json`) with your change.
5. Start the app. It applies the migration.

For SQL that drizzle-kit can't generate run `pnpm db:generate --custom --name=<name>`and write the SQL yourself. Separate statements with `--> statement-breakpoint`.

Never edit a migration once it has been committed and make a new one instead.

## Setting up a database

The `dataset` schema must exist, without the app's tables. The app creates them, and its migration history
(`__drizzle_migrations`), on first start.

## If the app won't start

| Log message                      | Fix                                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| `edited after they were applied` | Put the migration file back and make the change in a new migration.                          |
| A MySQL error                    | Fix the migration or the data, then restart. Statements before the failing one stay applied. |
