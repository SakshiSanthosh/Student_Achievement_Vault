'use strict';

const fs = require('fs');
const path = require('path');
const {
  DEMO_TAG,
  createSamplePngBuffer,
  createSampleCertificatePdfBuffer,
  assertSafeDemoCleanupCandidate,
  buildDemoBlueprint,
} = require('../scripts/demoAssets');

describe('DEMO_ Seeder & Cleanup Safety Guarantees', () => {
  test('generates valid PDF (%PDF-1.4) certificates and PNG assets in memory', () => {
    const pdfBuf = createSampleCertificatePdfBuffer({
      studentName: 'DEMO_Aarav Kini',
      usn: '4MW99DM001',
      eventTitle: 'DEMO_Hackathon Test',
    });
    expect(pdfBuf.subarray(0, 8).toString('utf8')).toBe('%PDF-1.4');
    expect(pdfBuf.toString('utf8')).toContain('DEMO_Hackathon Test');
    expect(pdfBuf.toString('utf8')).toContain(DEMO_TAG);

    const pngBuf = createSamplePngBuffer({ style: 'poster', width: 120, height: 160 });
    expect(pngBuf.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  });

  test('blueprint preserves Technical (category_id=1), keeps Demo HOD strictly in CSE (dept_id=3), and covers all 4 roles', () => {
    const bp = buildDemoBlueprint({
      departments: [
        { dept_id: 1, dept_name: 'AI-ML' },
        { dept_id: 2, dept_name: 'AI-DS' },
        { dept_id: 3, dept_name: 'CSE' },
      ],
      unassignedCategoryIds: [1, 2, 3, 4, 5], // Even if 1 were passed, Technical must be excluded
      hasParticipationsTable: true,
    });

    expect(bp.accounts).toHaveLength(10);
    expect(bp.accounts.every((a) => a.is_demo === true)).toBe(true);
    expect(bp.accounts.every((a) => !/DEMO[_-]/i.test(a.name) && !/DEMO-/i.test(a.usn_or_emp_id))).toBe(true);
    expect(bp.achievements.every((a) => !/^DEMO_/i.test(a.title))).toBe(true);
    expect(bp.teams.every((t) => !/^DEMO_/i.test(t.team_name))).toBe(true);
    expect(bp.participations.every((p) => !/^DEMO_/i.test(p.event_name))).toBe(true);
    expect(
      bp.posterTemplates.every(
        (t) =>
          !/^DEMO_/i.test(t.template_name) &&
          !/\(DEMO\)/i.test(String(t.layout_config?.subHeaderText || '')) &&
          t.layout_config?._is_demo === true
      )
    ).toBe(true);
    const roles = new Set(bp.accounts.map((a) => a.role));
    expect(roles).toEqual(new Set(['Student', 'Coordinator', 'HOD', 'Admin']));

    const hod = bp.accounts.find((a) => a.role === 'HOD');
    expect(hod.dept_id).toBe(3); // Strictly CSE in live schema (AI-ML is 1, AI-DS is 2)

    expect(bp.categoryAssignments.some((a) => a.category_id === 1)).toBe(false);
    expect(bp.categoryAssignments.map((a) => a.category_id)).toEqual([2, 3, 4, 5]);

    const statuses = new Set(bp.achievements.map((a) => a.status));
    expect(statuses).toEqual(new Set(['Pending', 'Verified', 'Rejected']));

    const achCats = new Set(bp.achievements.map((a) => a.category_id));
    expect(achCats).toEqual(new Set([1, 2, 3, 4, 5]));

    expect(bp.participations.length).toBeGreaterThanOrEqual(5);
    expect(bp.posters.some((p) => p.is_published === true)).toBe(true);
    expect(bp.posters.some((p) => p.is_published === false)).toBe(true);
  });

  test('cleanup safety guard refuses any real institutional user, achievement, participation, team, poster, template, or storage file', () => {
    expect(() =>
      assertSafeDemoCleanupCandidate('users', {
        user_id: 18,
        name: 'Rakshitha',
        email: 'rakshitha.24ad034@sode-edu.in',
        usn_or_emp_id: '4MW24AD055',
      })
    ).toThrow(/SAFETY ABORT/);

    expect(() =>
      assertSafeDemoCleanupCandidate('achievements', {
        achievement_id: 42,
        title: 'Smart India Hackathon Winner',
      })
    ).toThrow(/SAFETY ABORT/);

    expect(() =>
      assertSafeDemoCleanupCandidate('participations', {
        participation_id: 9,
        event_name: 'National AI Workshop',
      })
    ).toThrow(/SAFETY ABORT/);

    expect(() =>
      assertSafeDemoCleanupCandidate('teams', {
        team_id: 3,
        team_name: 'Real Student Team',
      })
    ).toThrow(/SAFETY ABORT/);

    expect(() =>
      assertSafeDemoCleanupCandidate('poster_templates', {
        template_id: 1,
        template_name: 'SMVITM Classic Maroon',
      })
    ).toThrow(/SAFETY ABORT/);

    expect(() =>
      assertSafeDemoCleanupCandidate('posters', {
        poster_id: 5,
        poster_file_id: 'sb:posters/posters/POSTER_5_real.png',
        edit_data: { title: 'Real Poster' },
      })
    ).toThrow(/SAFETY ABORT/);

    expect(() =>
      assertSafeDemoCleanupCandidate('storage', {
        bucket: 'certificates',
        path: 'students/18/CERT_123_real.pdf',
      })
    ).toThrow(/SAFETY ABORT/);

    // Valid internal is_demo / structural objects pass even without DEMO_ name prefix
    expect(
      assertSafeDemoCleanupCandidate('users', {
        user_id: 999,
        name: 'Aarav Kini',
        email: 'demo.student1@sode-edu.in',
        usn_or_emp_id: '4MW99DM001',
        is_demo: true,
      })
    ).toBe(true);

    expect(
      assertSafeDemoCleanupCandidate('achievements', {
        achievement_id: 999,
        title: 'VTU Inter-Collegiate Badminton Gold',
        is_demo: true,
      })
    ).toBe(true);
  });

  test('.gitignore blocks local demo credentials and manifests from accidental Git commits', () => {
    const gitignore = fs.readFileSync(path.join(__dirname, '..', '..', '.gitignore'), 'utf8');
    expect(gitignore).toContain('backend/scripts/.demo-*');
    expect(gitignore).toContain('*.local.json');
  });
});
