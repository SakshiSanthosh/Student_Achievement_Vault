'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { supabaseAdmin } = require('../src/integrations/supabase/client');
const db = require('../src/integrations/supabase/db');
const storageService = require('../src/integrations/supabase/storageService');
const {
  DEMO_TAG,
  createSamplePngBuffer,
  createSampleCertificatePdfBuffer,
  buildDemoBlueprint,
} = require('./demoAssets');

const MANIFEST_PATH = path.join(__dirname, '.demo-seed-manifest.json');
const CREDENTIALS_PATH = path.join(__dirname, '.demo-credentials.local.json');

function generateSecureDemoPassword() {
  return `SavDemo#${crypto.randomBytes(8).toString('base64url')}9`;
}

function buildDemoWalkthrough(blueprint) {
  return [
    '=== DSAV PRESENTATION WALKTHROUGH (USING DEMO_ DATASET) ===',
    `Credentials file (local, gitignored): ${CREDENTIALS_PATH}`,
    '',
    '1. STUDENT PORTAL (Demo Student 1 — CSE Dept 1: demo.student1@sode-edu.in)',
    '   - Dashboard: Verify CSE welcome banner, avatar portrait, 4 achievement StatCards (2 Pending, 2 Verified, 1 Rejected), and separate Participations counter.',
    '   - My Achievements: Switch All / Prize Achievements / Participations tabs; inspect Coordinator rejection feedback on DEMO_NSS Best Volunteer Award + linked resubmission; inspect Team badge on DEMO_VTU Inter-Collegiate Badminton Gold; open CertificateViewer (PDF); click "View Official Poster" on Verified record.',
    '   - Team Privacy Check: Sign in as Demo Student 2 (demo.student2@sode-edu.in) and verify teammate certificate for DEMO_Team CSE Mavericks stays hidden/private to lead Student 1.',
    '   - Add Achievement & Edit/Resubmit/Delete: Edit a Pending submission or create/resubmit a prize achievement; test Add Participation direct save + Edit + Delete on Participations.',
    '   - My Profile: Update display name or profile photo and verify refresh.',
    '',
    '2. COORDINATOR PORTAL (Demo Coordinator Alpha: demo.coord1@sode-edu.in)',
    '   - Note: Technical (category_id=1) stays untouched; Coordinator Alpha reviews assigned unassigned categories (e.g. Sports/Cultural).',
    '   - Dashboard & Charts: Verify category-scoped counts & charts exclude Technical & Academic/Other records.',
    '   - Pending Verifications: Open pending record, inspect dummy PDF certificate & stage photo, Approve one and Reject one with mandatory remarks.',
    '   - All Records: Filter by Category/Status/Department/USN and export Excel/PDF.',
    '   - Generate Poster (Poster Studio): View Ready Verified achievements, Generated Posters (Published & Draft), preview/publish Draft poster, copy /share/poster/:id link.',
    '   - Poster Templates & Reports: Inspect/toggle DEMO_SMVITM templates and run category-scoped PDF/Excel report exports.',
    '',
    '3. HOD PORTAL (Demo HOD CSE — Dept 3 CSE: demo.hod.cse@sode-edu.in)',
    '   - Note: Existing AI-DS HOD (dept_id=2) stays completely untouched (and AI-ML is dept_id=1).',
    '   - Dashboard: Confirm "Achievements by Department" shows ONLY CSE students (Demo Students 1 & 2) and excludes all AI-DS students (Demo Students 3, 4, 5).',
    '   - Reports: Confirm CSE department filter is locked, export PDF/Excel report, and inspect report history.',
    '   - Poster Access Check: Open published CSE poster URL (/share/poster/:id) -> allowed; open published AI-DS poster URL -> blocked (403); open unpublished draft poster -> blocked (403).',
    '',
    '4. ADMIN PORTAL (Demo System Admin: demo.admin@sode-edu.in)',
    '   - Dashboard: Inspect total users and active/inactive breakdown.',
    '   - Manage Users: Filter by Student/Coordinator/HOD/Admin/Inactive; test status toggle on DEMO_Inactive Student (demo.inactive@sode-edu.in blocked login when inactive); view Coordinator Category Assignments (leave Technical untouched; test reassigning demo category between Coord Alpha and Coord Beta); view Departments.',
    '   - Poster Templates & Reports: Inspect cross-department institutional templates, reports, and report logs.',
  ].join('\n');
}

async function inspectLiveStateReadOnly(adminClient) {
  if (!adminClient) {
    throw new Error('Supabase Admin client is not configured. Check backend/.env.');
  }

  const [{ data: departments, error: deptErr }, { data: categories, error: catErr }] = await Promise.all([
    adminClient.from('departments').select('dept_id, dept_name').order('dept_id'),
    adminClient.from('categories').select('category_id, category_name').order('category_id'),
  ]);
  if (deptErr) throw deptErr;
  if (catErr) throw catErr;

  let assignments = [];
  const primaryAssign = await adminClient
    .from('coordinator_category_assignments')
    .select('assignment_id, coordinator_id, category_id, assigned_at');
  if (!primaryAssign.error) {
    assignments = primaryAssign.data || [];
  } else {
    const fallbackAssign = await adminClient
      .from('coordinator_categories')
      .select('*');
    if (!fallbackAssign.error) assignments = fallbackAssign.data || [];
  }

  const occupiedCategoryIds = new Set(assignments.map((a) => Number(a.category_id)));
  const unassignedCategoryIds = (categories || [])
    .map((c) => Number(c.category_id))
    .filter((id) => !occupiedCategoryIds.has(id) && id !== 1);

  const partCheck = await adminClient
    .from('participations')
    .select('participation_id')
    .limit(1);
  const hasParticipationsTable = !partCheck.error;

  const { data: existingUsers, error: userErr } = await adminClient
    .from('users')
    .select('user_id, name, email, usn_or_emp_id, role, dept_id, is_active');
  if (userErr) throw userErr;

  const { count: existingAchCount } = await adminClient
    .from('achievements')
    .select('achievement_id', { count: 'exact', head: true });

  const demoEmailSet = new Set([
    'demo.student1@sode-edu.in',
    'demo.student2@sode-edu.in',
    'demo.student3@sode-edu.in',
    'demo.student4@sode-edu.in',
    'demo.student5@sode-edu.in',
    'demo.coord1@sode-edu.in',
    'demo.coord2@sode-edu.in',
    'demo.hod.cse@sode-edu.in',
    'demo.admin@sode-edu.in',
    'demo.inactive@sode-edu.in',
  ]);
  const collidingUsers = (existingUsers || []).filter(
    (u) => demoEmailSet.has(String(u.email || '').toLowerCase()) || /^4MW99DM\d{3}$/i.test(String(u.usn_or_emp_id || ''))
  );

  return {
    departments: departments || [],
    categories: categories || [],
    assignments,
    occupiedCategoryIds: Array.from(occupiedCategoryIds),
    unassignedCategoryIds,
    hasParticipationsTable,
    existingUserCount: (existingUsers || []).length,
    existingAchievementCount: existingAchCount || 0,
    collidingUsers,
  };
}

function summarizeDryRun(liveState, blueprint) {
  const statusCounts = blueprint.achievements.reduce((acc, a) => {
    acc[a.status] = (acc[a.status] || 0) + 1;
    return acc;
  }, {});
  const categoryCounts = blueprint.achievements.reduce((acc, a) => {
    acc[a.category_id] = (acc[a.category_id] || 0) + 1;
    return acc;
  }, {});

  const plannedStorageFiles = [];
  blueprint.accounts.forEach((acc) => {
    plannedStorageFiles.push(`profile-photos/students/profile_<new_user_id>_<ts>_DEMO_${acc.key}.png`);
  });
  blueprint.achievements.forEach((ach) => {
    plannedStorageFiles.push(`certificates/students/<owner_user_id>/CERT_<ts>_DEMO_${ach.key}.pdf`);
    if (ach.hasStagePhoto) {
      plannedStorageFiles.push(`certificates/event-photos/<owner_user_id>/EVENT_<ts>_DEMO_${ach.key}.png`);
    }
  });
  if (blueprint.hasParticipationsTable) {
    blueprint.participations.forEach((p) => {
      plannedStorageFiles.push(`certificates/students/<owner_user_id>/CERT_<ts>_DEMO_${p.key}.pdf`);
    });
  }
  blueprint.posters.forEach((pst) => {
    plannedStorageFiles.push(`posters/POSTER_<new_poster_id>_<ts>_DEMO_${pst.key}.png`);
  });

  return {
    mode: 'DRY_RUN (READ-ONLY — ZERO WRITES EXECUTED)',
    liveSchemaInspection: {
      departments: liveState.departments,
      categories: liveState.categories,
      existingOccupiedCategoryIds: liveState.occupiedCategoryIds,
      safeUnassignedCategoryIdsForDemo: liveState.unassignedCategoryIds,
      participationsTableExistsLive: liveState.hasParticipationsTable,
      existingRealUsersCount: liveState.existingUserCount,
      existingRealAchievementsCount: liveState.existingAchievementCount,
      collidingDemoAccountsFound: liveState.collidingUsers.length,
    },
    plannedWrites: {
      authAccounts: blueprint.accounts.map((a) => ({
        email: a.email,
        name: a.name,
        usn_or_emp_id: a.usn_or_emp_id,
        role: a.role,
        dept_id: a.dept_id,
        is_active: a.is_active,
      })),
      coordinatorCategoryAssignments: blueprint.categoryAssignments,
      teams: blueprint.teams.map((t) => ({ team_name: t.team_name, members: t.memberKeys.length })),
      achievementsCount: blueprint.achievements.length,
      achievementsByStatus: statusCounts,
      achievementsByCategoryId: categoryCounts,
      verificationsCount: blueprint.achievements.filter((a) => a.status !== 'Pending').length,
      participationsCount: blueprint.hasParticipationsTable ? blueprint.participations.length : 0,
      participationsStatus: blueprint.hasParticipationsTable
        ? `READY (${blueprint.participations.length} records)`
        : 'SKIPPED_PENDING_MIGRATION_008 (run Migration 008 before seeding participations live)',
      posterTemplatesCount: blueprint.posterTemplates.length,
      postersCount: blueprint.posters.length,
      posterAchievementLinksCount: blueprint.posters.reduce((s, p) => s + p.linkedAchievementKeys.length, 0),
      reportLogsCount: blueprint.reportLogs.length,
      storageFilesCount: plannedStorageFiles.length,
      storageFileSample: plannedStorageFiles,
    },
  };
}

async function runSeed({ execute = false, adminClient = supabaseAdmin } = {}) {
  const liveState = await inspectLiveStateReadOnly(adminClient);
  const blueprint = buildDemoBlueprint({
    departments: liveState.departments,
    unassignedCategoryIds: liveState.unassignedCategoryIds,
    hasParticipationsTable: liveState.hasParticipationsTable,
  });

  if (!execute) {
    const dryRunReport = summarizeDryRun(liveState, blueprint);
    console.log(JSON.stringify(dryRunReport, null, 2));
    console.log('\nDRY-RUN COMPLETE: No Auth users, DB records, or Storage files were created or modified.');
    return dryRunReport;
  }

  if (fs.existsSync(MANIFEST_PATH)) {
    throw new Error(
      `Existing manifest found at ${MANIFEST_PATH}. Run cleanupDemoData.js --execute before re-seeding.`
    );
  }

  if (liveState.collidingUsers.length > 0) {
    throw new Error(
      `Found ${liveState.collidingUsers.length} existing DEMO_ colliding account(s). Run cleanupDemoData.js --scan-demo --execute first.`
    );
  }

  const manifest = {
    demo_tag: DEMO_TAG,
    created_at: new Date().toISOString(),
    auth_user_ids: [],
    user_ids: [],
    coordinator_assignment_category_ids: [],
    coordinator_ids: [],
    team_ids: [],
    achievement_ids: [],
    verification_ids: [],
    participation_ids: [],
    poster_template_ids: [],
    poster_ids: [],
    report_log_ids: [],
    storage_files: [],
  };
  const credentials = {};

  const persistManifest = () => {
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), { mode: 0o600 });
  };

  try {
    const usersByKey = new Map();

    // 1. Create Supabase Auth accounts + public.users rows + profile photos
    for (const acc of blueprint.accounts) {
      const password = process.env.DEMO_DEFAULT_PASSWORD || generateSecureDemoPassword();
      const { data: authCreated, error: authErr } = await adminClient.auth.admin.createUser({
        email: acc.email,
        password,
        email_confirm: true,
        user_metadata: {
          name: acc.name,
          role: acc.role,
          usn_or_emp_id: acc.usn_or_emp_id,
          demo_tag: DEMO_TAG,
        },
      });
      if (authErr || !authCreated?.user?.id) {
        throw authErr || new Error(`Failed creating auth user for ${acc.email}`);
      }
      manifest.auth_user_ids.push(authCreated.user.id);
      persistManifest();

      const insertedUser = await db.createUser({
        auth_id: authCreated.user.id,
        name: acc.name,
        usn_or_emp_id: acc.usn_or_emp_id,
        email: acc.email,
        role: acc.role,
        dept_id: acc.dept_id,
        year_of_study: acc.year_of_study,
        is_active: acc.is_active,
        is_demo: true,
        approval_status: 'Approved',
      });
      manifest.user_ids.push(insertedUser.user_id);
      persistManifest();

      const avatarBuf = createSamplePngBuffer({
        width: 256,
        height: 256,
        primaryRgb: acc.avatarRgb,
        style: 'avatar',
      });
      const photoPath = `students/profile_${insertedUser.user_id}_${Date.now()}_DEMO_${acc.key}.png`;
      await storageService.uploadFile({
        bucket: storageService.BUCKETS.PROFILE_PHOTOS,
        path: photoPath,
        buffer: avatarBuf,
        mimeType: 'image/png',
        upsert: true,
      });
      const photoFileId = `sb:${storageService.BUCKETS.PROFILE_PHOTOS}/${photoPath}`;
      manifest.storage_files.push({ bucket: storageService.BUCKETS.PROFILE_PHOTOS, path: photoPath });
      await db.updateUser(insertedUser.user_id, { photo_file_id: photoFileId });
      persistManifest();

      usersByKey.set(acc.key, insertedUser);
      credentials[acc.key] = {
        user_id: insertedUser.user_id,
        name: acc.name,
        email: acc.email,
        usn_or_emp_id: acc.usn_or_emp_id,
        role: acc.role,
        dept_id: acc.dept_id,
        is_active: acc.is_active,
        password,
      };
    }

    fs.writeFileSync(CREDENTIALS_PATH, JSON.stringify({ demo_tag: DEMO_TAG, accounts: credentials }, null, 2), { mode: 0o600 });

    // 2. Assign ONLY unassigned categories (never overwriting Technical or any occupied category)
    const demoAdminUser = usersByKey.get('admin_demo');
    const assignedCoordByCategoryId = new Map();
    for (const assign of blueprint.categoryAssignments) {
      const coordUser = usersByKey.get(assign.coordinatorKey);
      if (!coordUser) continue;
      const { data: currentCheck } = await adminClient
        .from('coordinator_category_assignments')
        .select('assignment_id')
        .eq('category_id', assign.category_id);
      if (Array.isArray(currentCheck) && currentCheck.length > 0) {
        console.warn(`Skipping category_id=${assign.category_id}: newly occupied in live DB.`);
        continue;
      }
      await db.assignCoordinatorCategory(coordUser.user_id, assign.category_id, demoAdminUser.user_id);
      assignedCoordByCategoryId.set(Number(assign.category_id), coordUser);
      manifest.coordinator_assignment_category_ids.push(assign.category_id);
      manifest.coordinator_ids.push(coordUser.user_id);
      persistManifest();
    }

    // 3. Create Teams & Members
    const teamsByKey = new Map();
    for (const teamSpec of blueprint.teams) {
      const leader = usersByKey.get(teamSpec.leaderKey);
      const teamRow = await db.createTeam(teamSpec.team_name, leader.user_id);
      manifest.team_ids.push(teamRow.team_id);
      persistManifest();
      for (const mKey of teamSpec.memberKeys) {
        const member = usersByKey.get(mKey);
        await db.addTeamMember(teamRow.team_id, member.user_id);
      }
      teamsByKey.set(teamSpec.key, teamRow);
      persistManifest();
    }

    // 4. Upload dummy PDF certificates & PNG stage photos -> insert Achievements & Verifications
    const achievementsByKey = new Map();
    const catNameMap = new Map(liveState.categories.map((c) => [Number(c.category_id), c.category_name]));

    for (const achSpec of blueprint.achievements) {
      const owner = usersByKey.get(achSpec.studentKey);
      const catName = catNameMap.get(achSpec.category_id) || 'Other';

      const pdfBuf = createSampleCertificatePdfBuffer({
        certificateKind: 'CERTIFICATE OF ACHIEVEMENT (DEMO)',
        studentName: owner.name,
        usn: owner.usn_or_emp_id,
        eventTitle: achSpec.title,
        category: catName,
        awardOrRole: achSpec.position,
        organizer: achSpec.organization_name,
        eventDate: achSpec.achievement_date,
      });
      const certPath = `students/${owner.user_id}/CERT_${Date.now()}_DEMO_${achSpec.key}.pdf`;
      await storageService.uploadFile({
        bucket: storageService.BUCKETS.CERTIFICATES,
        path: certPath,
        buffer: pdfBuf,
        mimeType: 'application/pdf',
        upsert: false,
      });
      const certFileId = `sb:${storageService.BUCKETS.CERTIFICATES}/${certPath}`;
      manifest.storage_files.push({ bucket: storageService.BUCKETS.CERTIFICATES, path: certPath });
      persistManifest();

      let stageFileId = null;
      if (achSpec.hasStagePhoto) {
        const stageBuf = createSamplePngBuffer({
          width: 480,
          height: 320,
          primaryRgb: [139, 26, 58],
          style: 'stage',
        });
        const stagePath = `event-photos/${owner.user_id}/EVENT_${Date.now()}_DEMO_${achSpec.key}.png`;
        await storageService.uploadFile({
          bucket: storageService.BUCKETS.CERTIFICATES,
          path: stagePath,
          buffer: stageBuf,
          mimeType: 'image/png',
          upsert: false,
        });
        stageFileId = `sb:${storageService.BUCKETS.CERTIFICATES}/${stagePath}`;
        manifest.storage_files.push({ bucket: storageService.BUCKETS.CERTIFICATES, path: stagePath });
        persistManifest();
      }

      const team = achSpec.teamKey ? teamsByKey.get(achSpec.teamKey) : null;
      const parentResub = achSpec.resubmissionOfKey ? achievementsByKey.get(achSpec.resubmissionOfKey) : null;

      const createdAch = await db.createAchievement({
        student_id: owner.user_id,
        category_id: achSpec.category_id,
        title: achSpec.title,
        description: achSpec.description,
        level: achSpec.level,
        position: achSpec.position,
        achievement_date: achSpec.achievement_date,
        achievement_year:
          achSpec.achievement_year !== undefined
            ? achSpec.achievement_year
            : (achSpec.achievement_date ? Number(String(achSpec.achievement_date).slice(0, 4)) : null),
        place: achSpec.place,
        organization_name: achSpec.organization_name,
        certificate_file_id: certFileId,
        stage_photo_file_id: stageFileId,
        team_id: team ? team.team_id : null,
        resubmission_of_id: parentResub ? parentResub.achievement_id : null,
        resubmission_cycle: achSpec.resubmission_cycle || 0,
        status: 'Pending',
        submitted_at: new Date().toISOString(),
        data_source: team ? 'TEAM_PORTAL' : 'STUDENT_PORTAL',
        is_demo: true,
      });
      manifest.achievement_ids.push(createdAch.achievement_id);
      achievementsByKey.set(achSpec.key, createdAch);
      persistManifest();

      if (achSpec.status === 'Verified' || achSpec.status === 'Rejected') {
        const reviewer =
          achSpec.reviewerKey === 'admin_demo'
            ? demoAdminUser
            : (assignedCoordByCategoryId.get(Number(achSpec.category_id)) ||
                usersByKey.get(achSpec.reviewerKey) ||
                demoAdminUser);
        const finalRemarks = achSpec.remarks || `${achSpec.status} for demonstration.`;

        const { data: rpcData, error: rpcError } = await adminClient.rpc(
          'decide_achievement_verification',
          {
            p_achievement_id: Number(createdAch.achievement_id),
            p_decision: achSpec.status,
            p_remarks: finalRemarks,
            p_reviewer_user_id: Number(reviewer.user_id),
          }
        );

        if (rpcError) {
          throw new Error(
            `Verification RPC failed for ${achSpec.key} (achievement_id=${createdAch.achievement_id}): ${rpcError.message || JSON.stringify(rpcError)}`
          );
        }

        const { data: verRows } = await adminClient
          .from('verification')
          .select('verification_id')
          .eq('achievement_id', createdAch.achievement_id);
        for (const vr of verRows || []) {
          if (vr?.verification_id && !manifest.verification_ids.includes(vr.verification_id)) {
            manifest.verification_ids.push(vr.verification_id);
          }
        }

        achievementsByKey.set(achSpec.key, {
          ...createdAch,
          status: rpcData?.status || achSpec.status,
          remarks: rpcData?.remarks ?? finalRemarks,
        });
        persistManifest();
      }
    }

    // 5. Participations (if Migration 008 table exists live)
    if (liveState.hasParticipationsTable) {
      for (const partSpec of blueprint.participations) {
        const owner = usersByKey.get(partSpec.studentKey);
        const catName = catNameMap.get(partSpec.category_id) || 'Other';
        const pdfBuf = createSampleCertificatePdfBuffer({
          certificateKind: 'CERTIFICATE OF PARTICIPATION (DEMO)',
          studentName: owner.name,
          usn: owner.usn_or_emp_id,
          eventTitle: partSpec.event_name,
          category: catName,
          awardOrRole: 'Participant (Direct Self-Recorded)',
          organizer: partSpec.organizer_name,
          eventDate: partSpec.event_date,
        });
        const partCertPath = `students/${owner.user_id}/CERT_${Date.now()}_DEMO_${partSpec.key}.pdf`;
        await storageService.uploadFile({
          bucket: storageService.BUCKETS.CERTIFICATES,
          path: partCertPath,
          buffer: pdfBuf,
          mimeType: 'application/pdf',
          upsert: false,
        });
        manifest.storage_files.push({ bucket: storageService.BUCKETS.CERTIFICATES, path: partCertPath });
        persistManifest();

        const team = partSpec.teamKey ? teamsByKey.get(partSpec.teamKey) : null;
        const createdPart = await db.createParticipation({
          student_id: owner.user_id,
          category_id: partSpec.category_id,
          event_name: partSpec.event_name,
          organizer_name: partSpec.organizer_name,
          event_date: partSpec.event_date,
          level: partSpec.level,
          participation_type: partSpec.participation_type,
          team_name: partSpec.team_name || null,
          team_id: team ? team.team_id : null,
          place: partSpec.place,
          description: partSpec.description,
          certificate_file_id: `sb:${storageService.BUCKETS.CERTIFICATES}/${partCertPath}`,
          is_demo: true,
        });
        manifest.participation_ids.push(createdPart.participation_id);
        persistManifest();
      }
    }

    // 6. Poster Templates
    const templatesByKey = new Map();
    for (const tplSpec of blueprint.posterTemplates) {
      const tplRow = await db.createPosterTemplate({
        template_name: tplSpec.template_name,
        category: tplSpec.category,
        layout_config: tplSpec.layout_config,
        is_active: tplSpec.is_active,
        is_demo: true,
      });
      manifest.poster_template_ids.push(tplRow.template_id);
      templatesByKey.set(tplSpec.key, tplRow);
      persistManifest();
    }

    // 7. Official Posters & Multi-Achievement Links
    for (const pstSpec of blueprint.posters) {
      const primaryAch = achievementsByKey.get(pstSpec.primaryAchievementKey);
      const tpl = templatesByKey.get(pstSpec.templateKey);
      const generator = usersByKey.get(pstSpec.generatedByKey);

      const createdPoster = await db.createPoster({
        achievement_id: primaryAch.achievement_id,
        template_id: tpl.template_id,
        generated_by: generator.user_id,
        is_demo: true,
        edit_data: {
          _demo_tag: DEMO_TAG,
          _is_demo: true,
          title: pstSpec.captionTitle,
          studentName: pstSpec.captionTitle,
          is_published: pstSpec.is_published,
          _is_published: pstSpec.is_published,
        },
      });
      manifest.poster_ids.push(createdPoster.poster_id);
      persistManifest();

      const posterBuf = createSamplePngBuffer({
        width: 540,
        height: 720,
        primaryRgb: pstSpec.posterStyleRgb,
        style: 'poster',
      });
      const posterPath = `posters/POSTER_${createdPoster.poster_id}_${Date.now()}_DEMO_${pstSpec.key}.png`;
      await storageService.uploadFile({
        bucket: storageService.BUCKETS.POSTERS,
        path: posterPath,
        buffer: posterBuf,
        mimeType: 'image/png',
        upsert: true,
      });
      manifest.storage_files.push({ bucket: storageService.BUCKETS.POSTERS, path: posterPath });
      persistManifest();

      await db.updatePoster(createdPoster.poster_id, {
        poster_file_id: `sb:${storageService.BUCKETS.POSTERS}/${posterPath}`,
        is_published: pstSpec.is_published,
      });

      for (const linkedKey of pstSpec.linkedAchievementKeys) {
        const linkedAch = achievementsByKey.get(linkedKey);
        if (linkedAch) {
          await db.linkPosterAchievement(createdPoster.poster_id, linkedAch.achievement_id);
        }
      }
      persistManifest();
    }

    // 8. Report Logs
    for (const logSpec of blueprint.reportLogs) {
      const actor = usersByKey.get(logSpec.generatedByKey);
      const createdLog = await db.logReport({
        generatedBy: actor.user_id,
        format: logSpec.format,
        filtersUsed: logSpec.filters_used,
        is_demo: true,
      });
      const pk = createdLog?.log_id || createdLog?.report_id || createdLog?.id;
      if (pk) manifest.report_log_ids.push(pk);
      persistManifest();
    }

    console.log('\nDEMO SEED COMPLETE.');
    console.log(`Manifest saved: ${MANIFEST_PATH}`);
    console.log(`Credentials saved locally (gitignored): ${CREDENTIALS_PATH}`);
    console.log('\n' + buildDemoWalkthrough(blueprint));
    return manifest;
  } catch (err) {
    persistManifest();
    console.error('Demo seed encountered an error. Partial manifest preserved for safe rollback:', err.message);
    throw err;
  }
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const execute = args.has('--execute');
  runSeed({ execute })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = {
  inspectLiveStateReadOnly,
  summarizeDryRun,
  runSeed,
  buildDemoWalkthrough,
  MANIFEST_PATH,
  CREDENTIALS_PATH,
};
