#!/bin/sh
# LOCAL TEST ONLY: applies migrations-proposed twice to a throwaway local PostgreSQL with a mock schema,
# then runs behaviour tests. Never point this at the real Supabase project.
# usage: PGHOST=/tmp/pgtest2 PGPORT=55432 sh tests/sql/run-local.sh
set -e
cd "$(dirname "$0")"
P="psql -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists ibrtest" -c "create database ibrtest"
P="$P -d ibrtest"
$P -f mock-supabase-schema.sql
for i in 1 2; do for f in ../../supabase/migrations-proposed/0*.sql; do $P -f "$f" >/dev/null; done; done
echo "migrations applied twice (idempotent)"
$P -f behaviour-tests.sql
