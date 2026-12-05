#!/bin/sh
# LOCAL TEST ONLY: 008 + 009 on a throwaway PostgreSQL with mock schema. Never point at Supabase.
# usage: PGHOST=/tmp/pgtest2 PGPORT=55432 sh tests/sql/run-home-cms.sh
set -e
cd "$(dirname "$0")"
JS_ID=$(node -e "const c=require('crypto');const b=c.createHash('sha256').update('IBR20-ORDER-COMPLETED:11111111-2222-4333-8444-555555555555').digest().subarray(0,16);b[6]=(b[6]&0x0f)|0x50;b[8]=(b[8]&0x3f)|0x80;const h=b.toString('hex');console.log(h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20))")
P="psql -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists ibrhome" -c "create database ibrhome"
P="$P -d ibrhome"
$P -f mock-supabase-schema.sql
$P -f home-cms-tests.sql
for i in 1 2; do
  $P -f ../../supabase/migrations-proposed/008_home_cms_and_campaigns.sql >/dev/null
  PGOPTIONS="-c ibr.events_table=analytics_events" $P -f ../../supabase/migrations-proposed/009_home_campaign_reporting.sql >/dev/null
done
echo "008 + 009 applied twice (idempotent)"
$P -v js_event_id="$JS_ID" -f home-cms-tests-2.sql
$P -f ../../supabase/migrations-proposed/009_home_campaign_reporting.rollback.sql >/dev/null
$P -f ../../supabase/migrations-proposed/008_home_cms_and_campaigns.rollback.sql >/dev/null
echo "rollback files applied cleanly"
