// @ts-check

/** @param {import('knex').Knex} knex */
exports.up = async function up(knex) {
  await knex.schema.createTable('environment_run', table => {
    table.string('id').primary().comment('Request id, shown in the run name');
    table.string('environment').notNullable().index();
    table.string('action').notNullable();
    table.string('actor').notNullable();
    table.string('status').notNullable();
    table.string('url').nullable();
    table.string('error', 500).nullable();
    table.timestamp('created_at', { useTz: true }).notNullable();
    table.timestamp('checked_at', { useTz: true }).nullable();
  });
  // Only one unfinished run per environment
  await knex.raw(
    `CREATE UNIQUE INDEX environment_run_active ON environment_run (environment)
     WHERE status IN ('queued', 'running')`,
  );
};

/** @param {import('knex').Knex} knex */
exports.down = async function down(knex) {
  await knex.schema.dropTable('environment_run');
};
