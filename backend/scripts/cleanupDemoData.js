'use strict';

const fs = require('fs');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { supabaseAdmin } = require('../src/integrations/supabase/client');
const storageService = require('../src/integrations/supabase/storageService');
const { assertSafeDemoCleanupCandidate, assertSafeDemoAuthUser } = require('./demoAssets');
const { MANIFEST_PATH, CREDENTIALS_PATH } = require('./seedDemoData');

function assertNoSupabaseError(res, operation) {
  if (res && res.error) {
    const err = new Error(`Cleanup aborted while ${operation}: ${res.error.message || JSON.stringify(res.error)}`);
    err.cause = res.error;
    throw err;
  }
  return res;
}

function isMissingRelationError(error) {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /does not exist|could not find the table/i.test(String(error.message || ''))
  );
}

async function findDemoRecordsFromManifestOrScan(adminClient, { scanDemo = false } = {}) {
  if (fs.existsSync(MANIFEST_PATH)) {
    return {
      source: 'manifest',
      manifest: JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')),
    };
  }

  if (!scanDemo) {
    return { source: 'none', manifest: null };
  }

  // Fallback read-only discovery strictly matching DEMO_ patterns
  const { data: users } = await adminClient
    .from('users')
    .select('user_id, auth_id, name, email, usn_or_emp_id, photo_file_id')
    .ilike('email', 'demo.%@sode-edu.in');

  const demoUsers = (users || []).filter((u) => {
    try {
      return assertSafeDemoCleanupCandidate('users', u);
    } catch {
      return false;
    }
  });
  const demoUserIds = demoUsers.map((u) => u.user_id);

  const { data: achs } = await adminClient
    .from('achievements')
    .select('achievement_id, title, certificate_file_id, stage_photo_file_id')
    .ilike('title', 'DEMO\\_%');
  const demoAchievements = (achs || []).filter((a) => {
    try {
      return assertSafeDemoCleanupCandidate('achievements', a);
    } catch {
      return false;
    }
  });

  let demoParticipations = [];
  const partRes = await adminClient
    .from('participations')
    .select('participation_id, event_name, certificate_file_id')
    .ilike('event_name', 'DEMO\\_%');
  if (!partRes.error && Array.isArray(partRes.data)) {
    demoParticipations = partRes.data.filter((p) => {
      try {
        return assertSafeDemoCleanupCandidate('participations', p);
      } catch {
        return false;
      }
    });
  }

  const { data: teams } = await adminClient
    .from('teams')
    .select('team_id, team_name')
    .ilike('team_name', 'DEMO\\_%');

  const { data: tpls } = await adminClient
    .from('poster_templates')
    .select('template_id, template_name')
    .ilike('template_name', 'DEMO\\_%');

  const { data: posters } = await adminClient
    .from('posters')
    .select('poster_id, poster_file_id, edit_data');
  const demoPosters = (posters || []).filter((p) => {
    try {
      return assertSafeDemoCleanupCandidate('posters', p);
    } catch {
      return false;
    }
  });

  const storageFiles = [];
  const collectFile = (ref) => {
    const parsed = storageService.parseFileRef(ref);
    if (parsed && parsed.path.includes('DEMO_')) {
      storageFiles.push({ bucket: parsed.bucket, path: parsed.path });
    }
  };
  demoUsers.forEach((u) => collectFile(u.photo_file_id));
  demoAchievements.forEach((a) => {
    collectFile(a.certificate_file_id);
    collectFile(a.stage_photo_file_id);
  });
  demoParticipations.forEach((p) => collectFile(p.certificate_file_id));
  demoPosters.forEach((p) => collectFile(p.poster_file_id));

  return {
    source: 'scan_demo',
    manifest: {
      auth_user_ids: demoUsers.map((u) => u.auth_id).filter(Boolean),
      user_ids: demoUserIds,
      coordinator_ids: demoUserIds,
      team_ids: (teams || []).map((t) => t.team_id),
      achievement_ids: demoAchievements.map((a) => a.achievement_id),
      participation_ids: demoParticipations.map((p) => p.participation_id),
      poster_template_ids: (tpls || []).map((t) => t.template_id),
      poster_ids: demoPosters.map((p) => p.poster_id),
      storage_files: storageFiles,
    },
  };
}

async function runCleanup({ execute = false, scanDemo = false, adminClient = supabaseAdmin } = {}) {
  if (!adminClient) {
    throw new Error('Supabase Admin client is not configured. Check backend/.env.');
  }

  const { source, manifest } = await findDemoRecordsFromManifestOrScan(adminClient, { scanDemo });
  if (!manifest) {
    console.log('No demo manifest found and --scan-demo was not specified. Nothing to clean up.');
    return { status: 'NO_DEMO_DATA_FOUND' };
  }

  // Verify every candidate before planning/deleting so non-DEMO data can NEVER be touched
  const verifiedUsers = [];
  if (manifest.user_ids?.length) {
    let res = await adminClient
      .from('users')
      .select('user_id, auth_id, name, email, usn_or_emp_id, is_demo')
      .in('user_id', manifest.user_ids);
    if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
      res = await adminClient
        .from('users')
        .select('user_id, auth_id, name, email, usn_or_emp_id')
        .in('user_id', manifest.user_ids);
    }
    assertNoSupabaseError(res, 'verifying demo users');
    for (const row of res.data || []) {
      assertSafeDemoCleanupCandidate('users', row);
      verifiedUsers.push(row);
    }
  }

  const verifiedAchievements = [];
  if (manifest.achievement_ids?.length) {
    let res = await adminClient
      .from('achievements')
      .select('achievement_id, title, is_demo')
      .in('achievement_id', manifest.achievement_ids);
    if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
      res = await adminClient
        .from('achievements')
        .select('achievement_id, title')
        .in('achievement_id', manifest.achievement_ids);
    }
    assertNoSupabaseError(res, 'verifying demo achievements');
    for (const row of res.data || []) {
      assertSafeDemoCleanupCandidate('achievements', row);
      verifiedAchievements.push(row);
    }
  }

  const verifiedParticipations = [];
  if (manifest.participation_ids?.length) {
    let res = await adminClient
      .from('participations')
      .select('participation_id, event_name, is_demo')
      .in('participation_id', manifest.participation_ids);
    if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
      res = await adminClient
        .from('participations')
        .select('participation_id, event_name')
        .in('participation_id', manifest.participation_ids);
    }
    if (res.error && !isMissingRelationError(res.error)) {
      assertNoSupabaseError(res, 'verifying demo participations');
    }
    if (!res.error) {
      for (const row of res.data || []) {
        assertSafeDemoCleanupCandidate('participations', row);
        verifiedParticipations.push(row);
      }
    }
  }

  const verifiedTeams = [];
  if (manifest.team_ids?.length) {
    let res = await adminClient
      .from('teams')
      .select('team_id, team_name, is_demo')
      .in('team_id', manifest.team_ids);
    if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
      res = await adminClient
        .from('teams')
        .select('team_id, team_name')
        .in('team_id', manifest.team_ids);
    }
    assertNoSupabaseError(res, 'verifying demo teams');
    for (const row of res.data || []) {
      assertSafeDemoCleanupCandidate('teams', row);
      verifiedTeams.push(row);
    }
  }

  const verifiedTemplates = [];
  if (manifest.poster_template_ids?.length) {
    let res = await adminClient
      .from('poster_templates')
      .select('template_id, template_name, layout_config, is_demo')
      .in('template_id', manifest.poster_template_ids);
    if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
      res = await adminClient
        .from('poster_templates')
        .select('template_id, template_name, layout_config')
        .in('template_id', manifest.poster_template_ids);
    }
    assertNoSupabaseError(res, 'verifying demo poster_templates');
    for (const row of res.data || []) {
      assertSafeDemoCleanupCandidate('poster_templates', row);
      verifiedTemplates.push(row);
    }
  }

  const verifiedPosters = [];
  if (manifest.poster_ids?.length) {
    let res = await adminClient
      .from('posters')
      .select('poster_id, poster_file_id, edit_data, is_demo')
      .in('poster_id', manifest.poster_ids);
    if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
      res = await adminClient
        .from('posters')
        .select('poster_id, poster_file_id, edit_data')
        .in('poster_id', manifest.poster_ids);
    }
    assertNoSupabaseError(res, 'verifying demo posters');
    for (const row of res.data || []) {
      assertSafeDemoCleanupCandidate('posters', row);
      verifiedPosters.push(row);
    }
  }

  const verifiedStorageFiles = (manifest.storage_files || []).filter((f) =>
    assertSafeDemoCleanupCandidate('storage', f)
  );

  // Collect both linked and potentially orphaned manifest Auth IDs, verifying each Auth record
  const candidateAuthIds = [
    ...new Set([
      ...verifiedUsers.map((u) => u.auth_id).filter(Boolean),
      ...(manifest.auth_user_ids || []).filter(Boolean),
    ]),
  ];
  const verifiedAuthIds = [];
  for (const authId of candidateAuthIds) {
    const { data: authLookup, error: authLookupErr } = await adminClient.auth.admin.getUserById(authId);
    if (authLookupErr) {
      if (authLookupErr.status === 404 || /not found/i.test(String(authLookupErr.message || ''))) {
        continue;
      }
      assertNoSupabaseError({ error: authLookupErr }, `inspecting Auth user ${authId}`);
    }
    if (authLookup?.user) {
      assertSafeDemoAuthUser(authLookup.user);
      verifiedAuthIds.push(authId);
    }
  }

  const summary = {
    mode: execute ? 'EXECUTE' : 'DRY_RUN (READ-ONLY — ZERO DELETIONS PERFORMED)',
    source,
    verifiedDeleteTargets: {
      users: verifiedUsers.map((u) => `${u.user_id}:${u.email}`),
      authAccounts: verifiedAuthIds.length,
      achievements: verifiedAchievements.length,
      participations: verifiedParticipations.length,
      teams: verifiedTeams.length,
      posters: verifiedPosters.length,
      posterTemplates: verifiedTemplates.length,
      storageFiles: verifiedStorageFiles.length,
    },
  };

  if (!execute) {
    console.log(JSON.stringify(summary, null, 2));
    console.log('\nCLEANUP DRY-RUN COMPLETE: Zero records, Auth users, or files were deleted.');
    return summary;
  }

  // Reverse FK cleanup order (all IDs verified strictly as DEMO_; aborts on any error)
  const verifiedUserIds = verifiedUsers.map((u) => u.user_id);
  const verifiedAchIds = verifiedAchievements.map((a) => a.achievement_id);
  const verifiedPartIds = verifiedParticipations.map((p) => p.participation_id);
  const verifiedTeamIds = verifiedTeams.map((t) => t.team_id);
  const verifiedPosterIds = verifiedPosters.map((p) => p.poster_id);
  const verifiedTemplateIds = verifiedTemplates.map((t) => t.template_id);

  if (verifiedUserIds.length > 0) {
    assertNoSupabaseError(
      await adminClient.from('report_log').delete().in('generated_by', verifiedUserIds),
      'deleting demo report_log rows'
    );
    const coordRes = await adminClient
      .from('coordinator_category_assignments')
      .delete()
      .in('coordinator_id', verifiedUserIds);
    if (coordRes.error && !isMissingRelationError(coordRes.error)) {
      assertNoSupabaseError(coordRes, 'deleting demo coordinator_category_assignments');
    }
  }
  if (verifiedPosterIds.length > 0) {
    assertNoSupabaseError(
      await adminClient.from('poster_achievements').delete().in('poster_id', verifiedPosterIds),
      'deleting demo poster_achievements'
    );
    assertNoSupabaseError(
      await adminClient.from('posters').delete().in('poster_id', verifiedPosterIds),
      'deleting demo posters'
    );
  }
  if (verifiedTemplateIds.length > 0) {
    assertNoSupabaseError(
      await adminClient.from('poster_templates').delete().in('template_id', verifiedTemplateIds),
      'deleting demo poster_templates'
    );
  }
  if (verifiedAchIds.length > 0) {
    assertNoSupabaseError(
      await adminClient.from('verification').delete().in('achievement_id', verifiedAchIds),
      'deleting demo verification rows'
    );
    // Clear resubmission self-references safely before deleting parent/child achievement rows
    assertNoSupabaseError(
      await adminClient
        .from('achievements')
        .update({ resubmission_of_id: null })
        .in('achievement_id', verifiedAchIds),
      'clearing demo achievement resubmission_of_id self-references'
    );
    assertNoSupabaseError(
      await adminClient.from('achievements').delete().in('achievement_id', verifiedAchIds),
      'deleting demo achievements'
    );
  }
  if (verifiedPartIds.length > 0) {
    const partDelRes = await adminClient
      .from('participations')
      .delete()
      .in('participation_id', verifiedPartIds);
    if (partDelRes.error && !isMissingRelationError(partDelRes.error)) {
      assertNoSupabaseError(partDelRes, 'deleting demo participations');
    }
  }
  if (verifiedTeamIds.length > 0) {
    assertNoSupabaseError(
      await adminClient.from('team_members').delete().in('team_id', verifiedTeamIds),
      'deleting demo team_members'
    );
    assertNoSupabaseError(
      await adminClient.from('teams').delete().in('team_id', verifiedTeamIds),
      'deleting demo teams'
    );
  }
  if (verifiedUserIds.length > 0) {
    assertNoSupabaseError(
      await adminClient.from('users').delete().in('user_id', verifiedUserIds),
      'deleting demo public.users rows'
    );
  }

  // Delete verified Auth identities (including any orphaned manifest Auth IDs)
  for (const authId of verifiedAuthIds) {
    const delAuthRes = await adminClient.auth.admin.deleteUser(authId);
    assertNoSupabaseError(delAuthRes, `deleting demo Auth user ${authId}`);
  }

  // Remove uploaded DEMO_ storage files grouped by bucket
  const byBucket = new Map();
  for (const file of verifiedStorageFiles) {
    if (!byBucket.has(file.bucket)) byBucket.set(file.bucket, []);
    byBucket.get(file.bucket).push(file.path);
  }
  for (const [bucket, paths] of byBucket.entries()) {
    const storageRes = await adminClient.storage.from(bucket).remove(paths);
    assertNoSupabaseError(storageRes, `removing demo storage files in bucket "${bucket}"`);
  }

  // Only remove manifest & local credentials after 100% of DB, Auth, and Storage deletions succeed
  if (fs.existsSync(MANIFEST_PATH)) fs.unlinkSync(MANIFEST_PATH);
  if (fs.existsSync(CREDENTIALS_PATH)) fs.unlinkSync(CREDENTIALS_PATH);

  console.log(JSON.stringify({ ...summary, status: 'CLEANUP_COMPLETE' }, null, 2));
  return { ...summary, status: 'CLEANUP_COMPLETE' };
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const execute = args.has('--execute');
  const scanDemo = args.has('--scan-demo');
  runCleanup({ execute, scanDemo })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Cleanup failed:', err);
      process.exit(1);
    });
}

module.exports = {
  runCleanup,
  findDemoRecordsFromManifestOrScan,
};
