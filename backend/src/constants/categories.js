/**
 * Categories Constants for Student Achievement Vault (SAV)
 * 
 * Strict Database Source of Truth:
 * ID 1: Technical
 * ID 2: Sports
 * ID 3: Cultural
 * ID 4: Academic
 * ID 5: Other
 */

const CATEGORIES = Object.freeze({
  1: 'Technical',
  2: 'Sports',
  3: 'Cultural',
  4: 'Academic',
  5: 'Other',
});

const CATEGORY_NAMES = Object.freeze(Object.values(CATEGORIES));

/**
 * Resolves category ID (integer 1-5) from name or string ID
 */
function resolveCategoryId(input) {
  if (input === null || input === undefined) return null;
  
  // If already numeric
  const numeric = Number(input);
  if (!isNaN(numeric) && CATEGORIES[numeric]) {
    return numeric;
  }

  // If passed as name string (e.g. 'Technical', 'TECHNICAL', 'CAT_TECH')
  const str = String(input).trim().toUpperCase();
  for (const [id, name] of Object.entries(CATEGORIES)) {
    if (name.toUpperCase() === str) {
      return Number(id);
    }
  }

  // Handle frontend mock mappings if passed
  if (str === 'CAT_TECH' || str.includes('TECH')) return 1;
  if (str === 'CAT_SPORTS' || str.includes('SPORT')) return 2;
  if (str === 'CAT_CULT' || str.includes('CULT')) return 3;
  if (str === 'CAT_ACAD' || str.includes('ACAD')) return 4;
  if (str === 'CAT_OTHER' || str.includes('OTHER') || str === 'CAT_INTERN' || str.includes('INTERN')) return 5;

  return null;
}

function resolveCategoryName(id) {
  const numeric = Number(id);
  return CATEGORIES[numeric] || 'Other';
}

/**
 * Resolves all assigned category IDs (array of numbers) for a coordinator user.
 * Supports multi-category assignments while staying compatible with single-assignment mocks.
 */
async function resolveCoordinatorCategoryIds(db, coordinatorId) {
  if (!db || !coordinatorId) return [];
  const ids = new Set();

  if (typeof db.getCoordinatorCategoriesForUser === 'function') {
    const rows = await db.getCoordinatorCategoriesForUser(coordinatorId);
    if (Array.isArray(rows)) {
      for (const r of rows) {
        if (r?.category_id) ids.add(Number(r.category_id));
      }
    }
  }

  if (ids.size === 0 && typeof db.getCoordinatorCategory === 'function') {
    const singleOrList = await db.getCoordinatorCategory(coordinatorId);
    if (Array.isArray(singleOrList)) {
      for (const r of singleOrList) {
        if (r?.category_id) ids.add(Number(r.category_id));
      }
    } else if (singleOrList?.category_id) {
      ids.add(Number(singleOrList.category_id));
    }
  }

  return Array.from(ids);
}

module.exports = {
  CATEGORIES,
  CATEGORY_NAMES,
  resolveCategoryId,
  resolveCategoryName,
  resolveCoordinatorCategoryIds,
};
