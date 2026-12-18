import fs from 'node:fs';
import path from 'node:path';
import type { GitHubUserSummary } from './oauthHelpers.ts';

const GITHUB_API_BASE = 'https://api.github.com';
const MAX_FILES = 350;
const MAX_SINGLE_FILE_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '.aistudio',
  '.next',
  '.cache',
]);

const EXCLUDED_PREFIXES = ['public/assets/aistudio'];

export interface WorkspaceFile {
  repoPath: string;
  contentBase64: string;
  sizeBytes: number;
}

export interface SnapshotFileInput {
  path: string;
  contentBase64: string;
}

export interface PublishGitHubResult {
  repoUrl: string;
  owner: string;
  repoName: string;
  branch: string;
  isPrivate: boolean;
  commitSha: string;
  commitUrl: string;
  fileCount: number;
  createdNew: boolean;
}

export class GitHubPublishError extends Error {
  statusCode: number;
  code: string;
  repoUrl?: string;

  constructor(message: string, statusCode = 500, code = 'PUBLISH_FAILED', repoUrl?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.repoUrl = repoUrl;
  }
}

function githubHeaders(accessToken: string, extra?: Record<string, string>): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${accessToken}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'BlockCraft-Studio',
    ...extra,
  };
}

async function githubFetchJson<T>(
  url: string,
  accessToken: string,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...githubHeaders(accessToken),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  return { ok: res.ok, status: res.status, data: data as T };
}

export async function fetchGitHubUser(accessToken: string): Promise<GitHubUserSummary> {
  const { ok, status, data } = await githubFetchJson<{
    login?: string;
    name?: string | null;
    avatar_url?: string;
    html_url?: string;
    message?: string;
  }>(`${GITHUB_API_BASE}/user`, accessToken);

  if (!ok || !data.login) {
    throw new GitHubPublishError(
      data.message || '无法获取 GitHub 用户信息，请重新授权。',
      status === 401 ? 401 : 502,
      status === 401 ? 'UNAUTHORIZED' : 'USER_FETCH_FAILED',
    );
  }

  return {
    login: data.login,
    name: data.name ?? null,
    avatarUrl: data.avatar_url || '',
    htmlUrl: data.html_url || `https://github.com/${data.login}`,
  };
}

export function normalizeRepoName(input: string | undefined): string {
  const raw = String(input || 'blockcraft-studio').trim();
  const sanitized = raw.replace(/\s+/g, '-').replace(/[^A-Za-z0-9._-]/g, '');
  if (!sanitized || sanitized === '.' || sanitized === '..') {
    throw new GitHubPublishError(
      '仓库名称不合法，请使用字母、数字、点、下划线或连字符。',
      400,
      'INVALID_REPO_NAME',
    );
  }
  return sanitized.slice(0, 100);
}

function shouldSkipFile(relPosixPath: string, fileName: string): boolean {
  if (fileName === '.DS_Store' || fileName.endsWith('.log') || fileName.endsWith('.tsbuildinfo')) {
    return true;
  }
  // Never push local .env secret files; preserve .env.example
  if ((fileName === '.env' || fileName.startsWith('.env.')) && fileName !== '.env.example') {
    return true;
  }
  if (EXCLUDED_PREFIXES.some((prefix) => relPosixPath.startsWith(prefix))) {
    return true;
  }
  return false;
}

export function collectWorkspaceFiles(rootDir: string): WorkspaceFile[] {
  const resolvedRoot = path.resolve(rootDir);
  const files: WorkspaceFile[] = [];
  let totalBytes = 0;

  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (files.length >= MAX_FILES) break;
      if (entry.isSymbolicLink()) continue;

      const resolvedPath = path.resolve(currentDir, entry.name);
      if (!resolvedPath.startsWith(resolvedRoot + path.sep)) continue;

      const relPosix = path.relative(resolvedRoot, resolvedPath).split(path.sep).join('/');
      if (!relPosix) continue;

      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name)) continue;
        if (EXCLUDED_PREFIXES.some((prefix) => relPosix === prefix || relPosix.startsWith(`${prefix}/`))) {
          continue;
        }
        walk(resolvedPath);
        continue;
      }

      if (!entry.isFile()) continue;
      if (shouldSkipFile(relPosix, entry.name)) continue;

      const stat = fs.statSync(resolvedPath);
      if (stat.size > MAX_SINGLE_FILE_BYTES) continue;
      if (totalBytes + stat.size > MAX_TOTAL_BYTES) continue;

      const buf = fs.readFileSync(resolvedPath);
      totalBytes += buf.length;
      files.push({
        repoPath: relPosix,
        contentBase64: buf.toString('base64'),
        sizeBytes: buf.length,
      });
    }
  }

  walk(resolvedRoot);

  // Add a clean README if not present
  if (!files.some((f) => f.repoPath.toLowerCase() === 'readme.md')) {
    const readmeText = `# BlockCraft Studio

Minecraft Java Edition 3D 模型、全套盔甲神装与资源包可视化工作台。

## Features

- 3D 方块与玩家穿戴盔甲/武器套装实时预览（支持第一人称、第三人称、鞘翅、副手盾牌/图腾与动作演算）
- 像素纹理绘制与程序化 UV 图集生成
- AI 驱动一键生成 Minecraft 模型与贴图方案
- 一键导出 Blockbench \`.bbmodel\`、MC 1.20.4 ~ 1.21.11 资源包 \`.zip\` 与 CustomCrops / CraftEngine / ItemsAdder / Oraxen 配置

## Quick Start

\`\`\`bash
npm install
npm run dev
\`\`\`

Configure \`GEMINI_API_KEY\` (and optional \`GITHUB_CLIENT_ID\` / \`GITHUB_CLIENT_SECRET\`) according to \`.env.example\`.
`;
    const buf = Buffer.from(readmeText, 'utf8');
    files.push({
      repoPath: 'README.md',
      contentBase64: buf.toString('base64'),
      sizeBytes: buf.length,
    });
  }

  return files;
}

function sanitizeSnapshotFiles(inputs: SnapshotFileInput[] | undefined): WorkspaceFile[] {
  if (!Array.isArray(inputs) || inputs.length === 0) return [];
  const safeFiles: WorkspaceFile[] = [];
  let totalBytes = 0;

  for (const item of inputs.slice(0, 100)) {
    if (!item || typeof item.path !== 'string' || typeof item.contentBase64 !== 'string') continue;
    const cleanedPath = item.path
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .split('/')
      .filter((seg) => seg && seg !== '.' && seg !== '..')
      .join('/');
    if (!cleanedPath) continue;

    const repoPath = `minecraft_pack_snapshot/${cleanedPath}`;
    const sizeBytes = Buffer.byteLength(item.contentBase64, 'base64');
    if (sizeBytes > MAX_SINGLE_FILE_BYTES || totalBytes + sizeBytes > 6 * 1024 * 1024) continue;

    totalBytes += sizeBytes;
    safeFiles.push({
      repoPath,
      contentBase64: item.contentBase64,
      sizeBytes,
    });
  }
  return safeFiles;
}

async function waitForHeadRef(
  owner: string,
  repoName: string,
  branch: string,
  accessToken: string,
): Promise<{ object?: { sha?: string } }> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await githubFetchJson<{ object?: { sha?: string }; message?: string }>(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/ref/heads/${encodeURIComponent(branch)}`,
      accessToken,
    );
    if (res.ok && res.data.object?.sha) {
      return res.data;
    }
    if (attempt < 5) {
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    }
  }
  throw new GitHubPublishError('仓库已创建，但主分支初始化超时，请重试推送。', 504, 'BRANCH_INIT_TIMEOUT');
}

export async function publishWorkspaceToGitHub(params: {
  accessToken: string;
  rootDir: string;
  repoName?: string;
  description?: string;
  isPrivate?: boolean;
  allowExistingRepo?: boolean;
  commitMessage?: string;
  snapshotFiles?: SnapshotFileInput[];
}): Promise<PublishGitHubResult> {
  const repoName = normalizeRepoName(params.repoName);
  const isPrivate = Boolean(params.isPrivate);
  const description =
    String(params.description || 'BlockCraft Studio — Minecraft 3D Model & Resource Pack Studio').trim().slice(0, 350);
  const commitMessage =
    String(params.commitMessage || 'feat: publish BlockCraft Studio project').trim().slice(0, 200) ||
    'feat: publish BlockCraft Studio project';

  const user = await fetchGitHubUser(params.accessToken);
  const owner = user.login;

  // 1. Check if repository already exists
  const existing = await githubFetchJson<{
    html_url?: string;
    default_branch?: string;
    private?: boolean;
    message?: string;
  }>(
    `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`,
    params.accessToken,
  );

  let createdNew = false;
  let defaultBranch = 'main';
  let repoUrl = `https://github.com/${owner}/${repoName}`;
  let actualPrivate = isPrivate;

  if (existing.ok && existing.data.html_url) {
    if (!params.allowExistingRepo) {
      throw new GitHubPublishError(
        `您的账号下已存在名为 "${repoName}" 的仓库。请勾选「更新已有同名仓库」或更换新的仓库名称。`,
        409,
        'REPO_EXISTS',
        existing.data.html_url,
      );
    }
    defaultBranch = existing.data.default_branch || 'main';
    repoUrl = existing.data.html_url;
    actualPrivate = Boolean(existing.data.private);
  } else if (existing.status === 404) {
    // 2. Create repository with auto_init so initial commit & main branch exist
    const created = await githubFetchJson<{
      html_url?: string;
      default_branch?: string;
      private?: boolean;
      message?: string;
    }>(`${GITHUB_API_BASE}/user/repos`, params.accessToken, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: repoName,
        description,
        private: isPrivate,
        auto_init: true,
      }),
    });

    if (!created.ok || !created.data.html_url) {
      const hint =
        isPrivate && (created.status === 403 || created.status === 404)
          ? '创建私有仓库需要完整 repo 权限，请使用私有仓库权限重新授权，或切换为公开仓库。'
          : created.data.message || '创建 GitHub 仓库失败。';
      throw new GitHubPublishError(hint, created.status === 403 ? 403 : 422, 'REPO_CREATE_FAILED');
    }

    createdNew = true;
    defaultBranch = created.data.default_branch || 'main';
    repoUrl = created.data.html_url;
    actualPrivate = Boolean(created.data.private);
  } else {
    throw new GitHubPublishError(
      existing.data.message || '查询 GitHub 仓库状态失败。',
      existing.status || 502,
      'REPO_LOOKUP_FAILED',
    );
  }

  // 3. Ensure HEAD ref exists (seed empty existing repo if needed)
  let baseCommitSha: string | undefined;
  if (!createdNew) {
    const refCheck = await githubFetchJson<{ object?: { sha?: string } }>(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/ref/heads/${encodeURIComponent(defaultBranch)}`,
      params.accessToken,
    );
    if (refCheck.ok && refCheck.data.object?.sha) {
      baseCommitSha = refCheck.data.object.sha;
    } else {
      // Empty existing repository: create initial seed commit via contents API
      const seedRes = await githubFetchJson<{ commit?: { sha?: string } }>(
        `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/contents/README.md`,
        params.accessToken,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: 'chore: initialize repository',
            content: Buffer.from(`# ${repoName}\n\n${description}\n`, 'utf8').toString('base64'),
            branch: defaultBranch,
          }),
        },
      );
      if (!seedRes.ok || !seedRes.data.commit?.sha) {
        throw new GitHubPublishError('目标空仓库初始化失败，请确认权限后重试。', 502, 'REPO_SEED_FAILED');
      }
      baseCommitSha = seedRes.data.commit.sha;
    }
  } else {
    const headRef = await waitForHeadRef(owner, repoName, defaultBranch, params.accessToken);
    baseCommitSha = headRef.object?.sha;
  }

  if (!baseCommitSha) {
    throw new GitHubPublishError('无法获取分支起始提交节点。', 502, 'BASE_COMMIT_MISSING');
  }

  const baseCommit = await githubFetchJson<{ tree?: { sha?: string } }>(
    `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/commits/${encodeURIComponent(baseCommitSha)}`,
    params.accessToken,
  );
  const baseTreeSha = baseCommit.data.tree?.sha;
  if (!baseCommit.ok || !baseTreeSha) {
    throw new GitHubPublishError('读取起始目录树失败。', 502, 'BASE_TREE_MISSING');
  }

  // 4. Collect workspace files + optional MC snapshot files
  const workspaceFiles = collectWorkspaceFiles(params.rootDir);
  const snapshotFiles = sanitizeSnapshotFiles(params.snapshotFiles);
  const fileMap = new Map<string, WorkspaceFile>();
  for (const f of workspaceFiles) fileMap.set(f.repoPath, f);
  for (const f of snapshotFiles) fileMap.set(f.repoPath, f);
  const allFiles = Array.from(fileMap.values());

  // 5. Create blobs in bounded parallel batches
  const treeEntries: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string }> = [];
  const BATCH_SIZE = 8;
  for (let i = 0; i < allFiles.length; i += BATCH_SIZE) {
    const batch = allFiles.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (file) => {
        const blobRes = await githubFetchJson<{ sha?: string; message?: string }>(
          `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/blobs`,
          params.accessToken,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              content: file.contentBase64,
              encoding: 'base64',
            }),
          },
        );
        if (!blobRes.ok || !blobRes.data.sha) {
          throw new GitHubPublishError(
            `上传文件 ${file.repoPath} 失败: ${blobRes.data.message || 'GitHub Blob 错误'}`,
            502,
            'BLOB_CREATE_FAILED',
          );
        }
        return {
          path: file.repoPath,
          mode: '100644' as const,
          type: 'blob' as const,
          sha: blobRes.data.sha,
        };
      }),
    );
    treeEntries.push(...results);
  }

  // 6. Create tree
  const treeRes = await githubFetchJson<{ sha?: string; message?: string }>(
    `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/trees`,
    params.accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base_tree: baseTreeSha,
        tree: treeEntries,
      }),
    },
  );
  if (!treeRes.ok || !treeRes.data.sha) {
    throw new GitHubPublishError(treeRes.data.message || '创建 Git 目录树失败。', 502, 'TREE_CREATE_FAILED');
  }

  // 7. Create commit
  const commitRes = await githubFetchJson<{ sha?: string; html_url?: string; message?: string }>(
    `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/commits`,
    params.accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: commitMessage,
        tree: treeRes.data.sha,
        parents: [baseCommitSha],
      }),
    },
  );
  if (!commitRes.ok || !commitRes.data.sha) {
    throw new GitHubPublishError(commitRes.data.message || '创建 Git 提交失败。', 502, 'COMMIT_CREATE_FAILED');
  }

  // 8. Update branch ref atomically
  const refUpdateRes = await githubFetchJson<{ message?: string }>(
    `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/refs/heads/${encodeURIComponent(defaultBranch)}`,
    params.accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sha: commitRes.data.sha,
        force: false,
      }),
    },
  );
  if (!refUpdateRes.ok) {
    throw new GitHubPublishError(
      refUpdateRes.data.message || '更新远端主分支引用失败。',
      502,
      'REF_UPDATE_FAILED',
    );
  }

  return {
    repoUrl,
    owner,
    repoName,
    branch: defaultBranch,
    isPrivate: actualPrivate,
    commitSha: commitRes.data.sha,
    commitUrl: `${repoUrl}/commit/${commitRes.data.sha}`,
    fileCount: allFiles.length,
    createdNew,
  };
}
