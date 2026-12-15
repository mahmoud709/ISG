/**
 * Access model.
 *
 * A permission row is one person on one folder: { folderId, userId, level }.
 * level is one of LEVELS. A row is an explicit decision for that node.
 *
 * Resolution walks the folder tree from the root down to the node and lets the
 * deepest explicit row win. That gives inheritance for free and, because the
 * deepest row can also be `none`, an override that narrows access without
 * touching the parent. No row anywhere means no access.
 *
 * Rows written before the level model carry `canUpload: true|false`; those are
 * read as 'upload' / 'view' so old data keeps working.
 */

export const LEVELS = ['none', 'view', 'download', 'upload', 'edit', 'manage', 'admin'];

const RANK = LEVELS.reduce((acc, level, i) => ({ ...acc, [level]: i }), {});

export const LEVEL_LABELS = {
  none: 'No access',
  view: 'View',
  download: 'View and download',
  upload: 'Upload and download',
  edit: 'Edit',
  manage: 'Manage',
  admin: 'Admin',
};

export function isLevel(value) {
  return Object.prototype.hasOwnProperty.call(RANK, value);
}

export function rankOf(level) {
  return RANK[level] ?? 0;
}

export function atLeast(level, minimum) {
  return rankOf(level) >= rankOf(minimum);
}

export function normalizeLevel(grant) {
  if (!grant) return null;
  if (isLevel(grant.level)) return grant.level;
  if (typeof grant.canUpload === 'boolean') return grant.canUpload ? 'upload' : 'view';
  return 'view';
}

export function folderById(tree, id) {
  return tree.folders.find((f) => f._id === id) || null;
}

/** Root first, node last. */
export function ancestors(tree, folderId) {
  const chain = [];
  let current = folderById(tree, folderId);
  let guard = 0;
  while (current && guard++ < 60) {
    chain.push(current);
    current = current.parentId ? folderById(tree, current.parentId) : null;
  }
  return chain.reverse();
}

/** The explicit row for this person on this exact folder, if any. */
export function grantFor(tree, userId, folderId) {
  return tree.permissions.find((p) => p.folderId === folderId && p.userId === userId) || null;
}

/**
 * What this person can actually do on this folder, and where that came from.
 * { level, sourceFolderId, inherited, explicit }
 */
export function effectiveAccess(tree, user, folderId) {
  if (!user) return { level: 'none', sourceFolderId: null, inherited: false, explicit: false };
  if (user.role === 'admin') return { level: 'admin', sourceFolderId: null, inherited: false, explicit: false };

  let result = { level: 'none', sourceFolderId: null, inherited: false, explicit: false };
  for (const folder of ancestors(tree, folderId)) {
    const grant = grantFor(tree, user._id, folder._id);
    if (!grant) continue;
    const level = normalizeLevel(grant);
    result = {
      level,
      sourceFolderId: folder._id,
      inherited: folder._id !== folderId,
      explicit: folder._id === folderId,
    };
  }
  return result;
}

export function levelFor(tree, user, folderId) {
  return effectiveAccess(tree, user, folderId).level;
}

export function canView(user, folderId, tree) {
  return atLeast(levelFor(tree, user, folderId), 'view');
}

export function canDownload(user, folderId, tree) {
  return atLeast(levelFor(tree, user, folderId), 'download');
}

export function canUpload(user, folderId, tree) {
  return atLeast(levelFor(tree, user, folderId), 'upload');
}

export function canEdit(user, folderId, tree) {
  return atLeast(levelFor(tree, user, folderId), 'edit');
}

export function canManage(user, folderId, tree) {
  return atLeast(levelFor(tree, user, folderId), 'manage');
}

/** Deleting anything needs the admin level; manage organises, it does not destroy. */
export function canDelete(user, folderId, tree) {
  return atLeast(levelFor(tree, user, folderId), 'admin');
}

export function visibleFolderIds(user, tree) {
  if (!user) return [];
  if (user.role === 'admin') return tree.folders.map((f) => f._id);
  return tree.folders.filter((f) => canView(user, f._id, tree)).map((f) => f._id);
}

export function childFolders(tree, parentId, user) {
  if (!user) return [];
  const reachable = user.role === 'admin' ? null : new Set();
  if (reachable) {
    for (const id of visibleFolderIds(user, tree)) {
      reachable.add(id);
      // Keep inaccessible ancestors in the navigation so a directly shared
      // subfolder can be reached without granting access to parent contents.
      for (const ancestor of ancestors(tree, id)) reachable.add(ancestor._id);
    }
  }
  return tree.folders
    .filter((f) => (f.parentId || null) === (parentId || null))
    .filter((f) => !reachable || reachable.has(f._id))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export function breadcrumb(tree, folderId) {
  return ancestors(tree, folderId);
}

export function folderPath(tree, folderId) {
  return breadcrumb(tree, folderId)
    .map((f) => f.name)
    .join(' / ');
}

export function descendantIds(tree, folderId) {
  const out = [];
  const walk = (id) => {
    for (const f of tree.folders.filter((x) => x.parentId === id)) {
      out.push(f._id);
      walk(f._id);
    }
  };
  walk(folderId);
  return out;
}

/** Every folder with this person's effective level, for the access audit screen. */
export function accessTable(tree, user) {
  return tree.folders.map((folder) => {
    const access = effectiveAccess(tree, user, folder._id);
    const source = access.sourceFolderId ? folderById(tree, access.sourceFolderId) : null;
    return {
      folder,
      level: access.level,
      explicit: access.explicit,
      inherited: access.inherited,
      sourceName: source ? source.name : null,
      path: folderPath(tree, folder._id),
    };
  });
}

export function rollupCounts(tree, rows) {
  const direct = Object.fromEntries(rows.map((r) => [r._id, { count: r.count, size: r.size }]));
  const out = Object.fromEntries(tree.folders.map((folder) => [folder._id, {
    count: direct[folder._id]?.count || 0,
    size: direct[folder._id]?.size || 0,
  }]));
  const byId = new Map(tree.folders.map((folder) => [folder._id, folder]));
  const depthOf = (folder) => {
    let depth = 0;
    let parent = folder.parentId ? byId.get(folder.parentId) : null;
    const seen = new Set([folder._id]);
    while (parent && !seen.has(parent._id) && depth < 60) {
      seen.add(parent._id);
      depth += 1;
      parent = parent.parentId ? byId.get(parent.parentId) : null;
    }
    return depth;
  };
  const deepestFirst = [...tree.folders].sort((a, b) => depthOf(b) - depthOf(a));
  for (const folder of deepestFirst) {
    const parent = folder.parentId ? out[folder.parentId] : null;
    if (parent && folder._id !== folder.parentId) {
      parent.count += out[folder._id].count;
      parent.size += out[folder._id].size;
    }
  }
  return out;
}
