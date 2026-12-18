import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  Github,
  Globe,
  Loader2,
  Lock,
  LogOut,
  UploadCloud,
} from 'lucide-react';
import type { MinecraftModelProject } from '../types/minecraft';
import { buildResourcePackSnapshotFiles } from '../utils/exporters';

interface GitHubUserSummary {
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
}

interface AuthStatusResponse {
  configured: boolean;
  connected: boolean;
  appUrl?: string;
  callbackUrl: string;
  user: GitHubUserSummary | null;
  hasPrivateScope: boolean;
}

interface PublishSuccessResponse {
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

interface GitHubPublishPanelProps {
  project: MinecraftModelProject;
}

function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

export const GitHubPublishPanel: React.FC<GitHubPublishPanelProps> = ({ project }) => {
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [connecting, setConnecting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [repoName, setRepoName] = useState<string>('blockcraft-studio');
  const [description, setDescription] = useState<string>(
    'BlockCraft Studio — Minecraft 3D Model & Resource Pack Studio',
  );
  const [isPrivate, setIsPrivate] = useState<boolean>(false);
  const [allowExistingRepo, setAllowExistingRepo] = useState<boolean>(false);
  const [includePackSnapshot, setIncludePackSnapshot] = useState<boolean>(false);
  const [commitMessage, setCommitMessage] = useState<string>(
    'feat: publish BlockCraft Studio project',
  );

  const [publishing, setPublishing] = useState<boolean>(false);
  const [publishPhase, setPublishPhase] = useState<string>('');
  const [publishError, setPublishError] = useState<string | null>(null);
  const [existingRepoUrl, setExistingRepoUrl] = useState<string | null>(null);
  const [publishResult, setPublishResult] = useState<PublishSuccessResponse | null>(null);
  const [copiedCallback, setCopiedCallback] = useState<boolean>(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const displayCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : status?.callbackUrl || '/auth/callback';

  const standaloneAppUrl = status?.appUrl || (typeof window !== 'undefined' ? window.location.origin : '/');
  const isOriginMismatch = (() => {
    if (typeof window === 'undefined' || !status?.appUrl) return false;
    try {
      return window.location.origin !== new URL(status.appUrl).origin;
    } catch {
      return false;
    }
  })();

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      if (!res.ok) throw new Error('无法读取 GitHub 授权状态');
      const data = (await res.json()) as AuthStatusResponse;
      setStatus(data);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '状态加载失败');
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void fetchAuthStatus();
  }, [fetchAuthStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(null);
        void fetchAuthStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(
          typeof event.data.error === 'string' && event.data.error
            ? event.data.error
            : 'GitHub 授权失败，请重试。',
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [fetchAuthStatus, stopPolling]);

  const handleCopyCallback = async () => {
    try {
      await navigator.clipboard.writeText(displayCallbackUrl);
      setCopiedCallback(true);
      window.setTimeout(() => setCopiedCallback(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConnect = async (visibilityMode: 'public' | 'private' = isPrivate ? 'private' : 'public') => {
    setAuthError(null);
    setPublishError(null);
    setConnecting(true);

    try {
      const response = await fetch(`/api/auth/url?visibility=${visibilityMode}`, {
        credentials: 'include',
      });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error || '获取 GitHub 授权地址失败');
      }

      const popup = window.open(payload.url, 'oauth_popup', 'width=600,height=720');
      if (!popup) {
        setConnecting(false);
        setAuthError('浏览器拦截了授权弹窗，请允许本站点弹出窗口后重试。');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        await fetchAuthStatus();
      }, 500);
    } catch (err) {
      setConnecting(false);
      setAuthError(err instanceof Error ? err.message : 'GitHub 授权启动失败');
    }
  };

  const handleLogout = async () => {
    setAuthError(null);
    setPublishError(null);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
      setPublishResult(null);
      await fetchAuthStatus();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '断开授权失败');
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishError(null);
    setExistingRepoUrl(null);
    setPublishResult(null);

    const cleanedRepo = repoName.trim().replace(/\s+/g, '-');
    if (!cleanedRepo) {
      setPublishError('请输入有效的 GitHub 仓库名称。');
      return;
    }

    if (isPrivate && status && !status.hasPrivateScope) {
      setPublishError('当前仅授予了公开仓库权限；如需创建私有仓库，请点击下方「授权私有仓库权限」或切换为公开仓库。');
      return;
    }

    setPublishing(true);
    setPublishPhase('正在打包工程源码与资源配置…');

    try {
      const snapshotFiles = includePackSnapshot
        ? buildResourcePackSnapshotFiles(project)
        : undefined;

      setPublishPhase(
        allowExistingRepo
          ? `正在提交代码至 ${cleanedRepo}…`
          : `正在创建仓库 ${cleanedRepo} 并提交源码…`,
      );

      const res = await fetch('/api/github/publish', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoName: cleanedRepo,
          description: description.trim(),
          isPrivate,
          allowExistingRepo,
          commitMessage: commitMessage.trim() || 'feat: publish BlockCraft Studio project',
          snapshotFiles,
        }),
      });

      const data = (await res.json()) as PublishSuccessResponse & {
        error?: string;
        code?: string;
        repoUrl?: string;
      };

      if (!res.ok) {
        if (data.code === 'REPO_EXISTS' && data.repoUrl) {
          setExistingRepoUrl(data.repoUrl);
        }
        if (res.status === 401) {
          await fetchAuthStatus();
        }
        throw new Error(data.error || '推送到 GitHub 失败');
      }

      setPublishResult(data);
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : '推送失败，请稍后重试。');
    } finally {
      setPublishing(false);
      setPublishPhase('');
    }
  };

  if (loadingStatus) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
        正在检测 GitHub 授权状态…
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
      {/* Left Column: Account Auth & Repo Settings */}
      <div className="lg:col-span-7 bg-[#0F1115] border border-white/10 rounded-lg p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1E222B] border border-white/10 flex items-center justify-center text-slate-100">
              {status?.connected && status.user?.avatarUrl ? (
                <img
                  src={status.user.avatarUrl}
                  alt={status.user.login}
                  className="w-8 h-8 rounded-lg object-cover"
                />
              ) : (
                <Github className="w-4 h-4" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-100">
                  {status?.connected && status.user
                    ? status.user.name || status.user.login
                    : 'GitHub OAuth 一键发布'}
                </span>
                {status?.connected && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono-tabular text-[11px]">
                    <CheckCircle2 className="w-3 h-3" />
                    @{status.user?.login || 'connected'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {status?.connected
                  ? '已授权创建仓库并直接推送当前应用完整源码'
                  : '通过官方 OAuth 弹窗授权，无需手动上传或命令行操作'}
              </p>
            </div>
          </div>

          {status?.connected ? (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1E222B] hover:bg-[#262B36] border border-white/10 text-slate-300 hover:text-white transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              断开连接
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleConnect('public')}
              disabled={connecting || !status?.configured}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/40 disabled:text-slate-900/70 text-slate-950 font-semibold transition-colors"
            >
              {connecting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Github className="w-3.5 h-3.5" />
              )}
              {connecting ? '等待弹窗授权…' : '连接 GitHub 账号'}
            </button>
          )}
        </div>

        {!status?.configured && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-1.5"
          >
            <div className="flex items-center gap-1.5 font-medium text-amber-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              需先在 AI Studio Secrets 中配置 GitHub OAuth 凭证
            </div>
            <p className="text-[11px] text-amber-100/80 leading-relaxed">
              请在 AI Studio 右上角 <span className="font-mono-tabular">Settings &gt; Secrets</span>{' '}
              中添加 <span className="font-mono-tabular">GITHUB_CLIENT_ID</span> 与{' '}
              <span className="font-mono-tabular">GITHUB_CLIENT_SECRET</span>，并将右侧回调地址填入您的 GitHub OAuth App。
            </p>
          </div>
        )}

        {isOriginMismatch && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-1.5"
          >
            <div className="flex items-center gap-1.5 font-medium text-amber-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              当前访问域名与 OAuth 回调域名不一致，授权 Cookie 将无法匹配
            </div>
            <a
              href={standaloneAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-400 text-slate-950 font-semibold text-[11px]"
            >
              在正确预览域名打开应用
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 space-y-1.5"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
              <span>{authError}</span>
            </div>
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <a
                href={standaloneAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E222B] hover:bg-[#262B36] border border-white/15 text-emerald-300 text-[11px] font-medium"
              >
                在独立标签页打开应用再授权
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        <form onSubmit={handlePublish} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">目标仓库名称</span>
              <input
                type="text"
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                placeholder="blockcraft-studio"
                className="w-full px-2.5 py-1.5 rounded-md bg-[#171A21] border border-white/10 text-slate-100 font-mono-tabular focus:outline-none focus:border-emerald-500/60"
              />
            </label>

            <div className="space-y-1">
              <span className="text-[11px] text-slate-400 block">仓库可见性</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border transition-colors ${
                    !isPrivate
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 font-medium'
                      : 'bg-[#171A21] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  公开 (Public)
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border transition-colors ${
                    isPrivate
                      ? 'bg-amber-500/15 border-amber-500/50 text-amber-300 font-medium'
                      : 'bg-[#171A21] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  私有 (Private)
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">仓库简介</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-md bg-[#171A21] border border-white/10 text-slate-200 focus:outline-none focus:border-emerald-500/60"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">提交说明 (Commit)</span>
              <input
                type="text"
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-md bg-[#171A21] border border-white/10 text-slate-200 font-mono-tabular focus:outline-none focus:border-emerald-500/60"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allowExistingRepo}
                  onChange={(e) => setAllowExistingRepo(e.target.checked)}
                  className="accent-emerald-500 rounded"
                />
                若仓库已存在则更新提交
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePackSnapshot}
                  onChange={(e) => setIncludePackSnapshot(e.target.checked)}
                  className="accent-emerald-500 rounded"
                />
                附带当前 MC 资源包快照
              </label>
            </div>

            {status?.connected && (
              <div className="flex items-center gap-2">
                {isPrivate && !status.hasPrivateScope && (
                  <button
                    type="button"
                    onClick={() => handleConnect('private')}
                    disabled={connecting}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-medium"
                  >
                    <Lock className="w-3 h-3" />
                    授权私有仓库权限
                  </button>
                )}

                <button
                  type="submit"
                  disabled={publishing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/40 text-slate-950 font-semibold transition-colors"
                >
                  {publishing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="w-3.5 h-3.5" />
                  )}
                  {publishing ? publishPhase || '正在推送…' : '创建仓库并推送代码'}
                </button>
              </div>
            )}
          </div>
        </form>
      </div>

      {/* Right Column: Callback URI Check, Scope Summary & Publish Result */}
      <div className="lg:col-span-5 bg-[#0F1115] border border-white/10 rounded-lg p-3 flex flex-col justify-between space-y-2.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-300">
              OAuth 回调地址 (Authorization callback URL)
            </span>
            <button
              type="button"
              onClick={handleCopyCallback}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E222B] hover:bg-[#262B36] border border-white/10 text-[11px] text-slate-300"
            >
              {copiedCallback ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              {copiedCallback ? '已复制' : '复制'}
            </button>
          </div>
          <code className="block px-2.5 py-1.5 rounded bg-[#171A21] border border-white/10 text-[11px] font-mono-tabular text-emerald-300 break-all">
            {displayCallbackUrl}
          </code>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            推送范围：完整前端与服务端源码、配置与静态资源，自动剔除{' '}
            <span className="font-mono-tabular text-slate-300">.env*</span>、
            <span className="font-mono-tabular text-slate-300">node_modules</span> 与构建缓存。
          </p>
          {!status?.connected && (
            <div className="pt-1">
              <a
                href={standaloneAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 underline decoration-sky-400/40"
              >
                如浏览器拦截 iframe Cookie，请点击在独立标签页打开后授权
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>

        {publishError && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 space-y-1.5"
          >
            <div className="flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
              <span>{publishError}</span>
            </div>
            {existingRepoUrl && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-rose-500/20">
                <a
                  href={existingRepoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-300 hover:underline font-mono-tabular"
                >
                  查看已有仓库
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setAllowExistingRepo(true);
                    setPublishError(null);
                  }}
                  className="px-2 py-0.5 rounded bg-[#1E222B] hover:bg-[#262B36] text-[11px] text-amber-300 border border-amber-500/30"
                >
                  允许更新此仓库
                </button>
              </div>
            )}
          </div>
        )}

        {publishResult && (
          <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/35 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                {publishResult.createdNew ? '已创建公开仓库并完成推送' : '已推送新提交至仓库'}
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#171A21] text-slate-300 font-mono-tabular text-[11px]">
                <GitBranch className="w-3 h-3 text-emerald-400" />
                {publishResult.branch}
              </span>
            </div>

            <div className="text-[11px] text-slate-300 font-mono-tabular flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>文件数: {publishResult.fileCount}</span>
              <a
                href={publishResult.commitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-300 hover:text-emerald-300 underline decoration-white/20"
              >
                Commit {publishResult.commitSha.slice(0, 7)}
              </a>
            </div>

            <a
              href={publishResult.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition-colors"
            >
              <Github className="w-3.5 h-3.5" />
              打开 {publishResult.owner}/{publishResult.repoName}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
