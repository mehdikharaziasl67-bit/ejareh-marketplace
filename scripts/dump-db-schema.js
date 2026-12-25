#!/usr/bin/env node
/**
 * ============================================================================
 *  خروجی گرفتن از ساختار دیتابیس «اجاره» — جایگزین psql/pg_dump
 * ============================================================================
 *  چون بک‌اند سایت با Node.js نوشته شده، پکیج `pg` از قبل روی سیستم شما نصب است.
 *  این اسکریپت را کنار پروژه‌ی بک‌اند (جایی که node_modules وجود دارد) بگذارید و
 *  اجرا کنید:
 *
 *      node dump-db-schema.js
 *
 *  خروجی: فایل `schema-export.txt` (فقط ساختار؛ بدون داده و بدون رمز)
 *  سپس محتوای همان فایل را در چت بفرستید.
 *
 *  آدرس دیتابیس از متغیر محیطی DATABASE_URL خوانده می‌شود؛ اگر تنظیم نشده باشد
 *  می‌توانید مستقیم در خط زیر مقدار بدهید (یا از فایل .env بک‌اند استفاده کنید).
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');

let connectionString = process.env.DATABASE_URL;

// اگر DATABASE_URL تنظیم نشده بود، تلاش می‌کنیم آن را از .env بخوانیم
if (!connectionString) {
  for (const candidate of ['.env', '.env.local', path.join('..', '.env')]) {
    if (fs.existsSync(candidate)) {
      const line = fs
        .readFileSync(candidate, 'utf8')
        .split(/\r?\n/)
        .find((l) => l.trim().startsWith('DATABASE_URL='));
      if (line) {
        connectionString = line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '');
        break;
      }
    }
  }
}

if (!connectionString) {
  console.error('DATABASE_URL پیدا نشد.');
  console.error('در PowerShell اجرا کنید:');
  console.error('  $env:DATABASE_URL = "postgresql://ejareh_user:YOUR_PASSWORD@localhost:5432/ejareh_marketplace"');
  console.error('  node dump-db-schema.js');
  process.exit(1);
}

let pg;
try {
  pg = require('pg');
} catch (e) {
  console.error('پکیج pg پیدا نشد. این فایل را داخل پوشه‌ی بک‌اند (کنار node_modules) اجرا کنید.');
  process.exit(1);
}

const OUT = 'schema-export.txt';

(async () => {
  const client = new pg.Client({ connectionString });
  await client.connect();

  const tables = await client.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name;
  `);

  if (tables.rows.length === 0) {
    console.error('هیچ جدولی در schema=public پیدا نشد.');
    await client.end();
    process.exit(1);
  }

  const lines = [];
  lines.push('# ساختار دیتابیس «اجاره» (فقط ساختار — بدون داده و بدون رمز)');
  lines.push(`# تاریخ خروجی: ${new Date().toISOString()}`);
  lines.push('');

  for (const { table_name } of tables.rows) {
    lines.push(`## TABLE ${table_name}`);

    const cols = await client.query(
      `SELECT column_name, data_type, is_nullable, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1
       ORDER BY ordinal_position;`,
      [table_name]
    );
    for (const c of cols.rows) {
      const def = c.column_default ? ` default=${c.column_default}` : '';
      const nul = c.is_nullable === 'NO' ? ' NOT NULL' : '';
      lines.push(`  ${c.column_name} ${c.data_type}${nul}${def}`);
    }

    const cons = await client.query(
      `SELECT tc.constraint_type, kcu.column_name
       FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
       WHERE tc.table_schema = 'public' AND tc.table_name = $1
       ORDER BY tc.constraint_type, kcu.ordinal_position;`,
      [table_name]
    );
    const pk = cons.rows.filter((r) => r.constraint_type === 'PRIMARY KEY').map((r) => r.column_name);
    if (pk.length) lines.push(`  PK: ${pk.join(', ')}`);

    const fks = await client.query(
      `SELECT kcu.column_name, ccu.table_name AS ref_table, ccu.column_name AS ref_column
       FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
       JOIN information_schema.constraint_column_usage ccu
         ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
       WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'FOREIGN KEY';`,
      [table_name]
    );
    for (const f of fks.rows) {
      lines.push(`  FK: ${f.column_name} -> ${f.ref_table}(${f.ref_column})`);
    }
    lines.push('');
  }

  await client.end();
  fs.writeFileSync(OUT, lines.join('\n'), 'utf8');

  console.log(`انجام شد: ${tables.rows.length} جدول در فایل ${OUT} ذخیره شد.`);
  console.log('این فایل فقط ساختار دارد (بدون داده و بدون رمز). محتوایش را در چت بفرستید.');
})().catch((err) => {
  console.error('خطا:', err.message);
  process.exit(1);
});
