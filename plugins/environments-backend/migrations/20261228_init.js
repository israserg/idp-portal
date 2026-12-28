// @ts-check

/** @param {import('knex').Knex} knex */
exports.up = async function up(knex) {
  await knex.schema.createTable('environment_state', table => {
    table.string('environment').primary().comment('Catalog entity ref');
    table.string('holder').nullable();
    table.timestamp('until', { useTz: true }).nullable();
    table.string('note').nullable();
    table.string('locked_by').nullable();
    table.string('lock_note').nullable();
  });
  await knex.schema.createTable('environment_history', table => {
    table.increments('id');
    table.string('environment').notNullable().index();
    table.string('action').notNullable();
    table.string('actor').notNullable();
    table.string('note').nullable();
    table.timestamp('at', { useTz: true }).notNullable();
  });
};

/** @param {import('knex').Knex} knex */
exports.down = async function down(knex) {
  await knex.schema.dropTable('environment_history');
  await knex.schema.dropTable('environment_state');
};
