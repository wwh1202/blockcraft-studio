import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getAppUrl,
  getRedirectUri,
  getSessionEntry,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionEntry,
  updateSessionUser,
} from './server/oauthHelpers.ts';
import {
  GitHubPublishError,
  fetchGitHubUser,
  publishWorkspaceToGitHub,
  type SnapshotFileInput,
} from './server/githubPublish.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VALID_ANGLES = [-45, -22.5, 0, 22.5, 45];

function snapMinecraftAngle(angle: number): number {
  let best = 0;
  let minDiff = Infinity;
  for (const candidate of VALID_ANGLES) {
    const diff = Math.abs(angle - candidate);
    if (diff < minDiff) {
      minDiff = diff;
      best = candidate;
    }
  }
  return best;
}

function clampCoord(v: number): number {
  if (!Number.isFinite(v)) return 8;
  return Math.max(-16, Math.min(32, Number(v.toFixed(2))));
}

function clampUv(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(16, Number(v.toFixed(2))));
}

interface RawElement {
  name: string;
  bone?: string;
  animateFloat?: boolean;
  from: number[];
  to: number[];
  rotationAxis?: string;
  rotationAngle?: number;
  rotationOrigin?: number[];
  uvRect: number[];
  isCutoutPlane?: boolean;
  emissive?: boolean;
}

const VALID_BONES = new Set(['head', 'torso', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg']);

function buildProportionalBoxFacesServer(
  from: [number, number, number],
  to: [number, number, number],
  uvRect: [number, number, number, number],
) {
  const [u1, v1, u2, v2] = uvRect;
  const uw = Math.max(0.5, u2 - u1);
  const vh = Math.max(0.5, v2 - v1);

  const dx = Math.max(0.2, to[0] - from[0]);
  const dy = Math.max(0.2, to[1] - from[1]);
  const dz = Math.max(0.2, to[2] - from[2]);
  const maxDim = Math.max(dx, dy, dz);

  const frac = (dim: number, span: number) =>
    Math.max(0.5, Math.min(span, (dim / maxDim) * span));

  const frontW = frac(dx, uw);
  const frontH = frac(dy, vh);
  const sideW = frac(dz, uw);
  const capH = frac(dz, vh);
  const sideOffsetU = uw > sideW * 1.3 ? u1 + (uw - sideW) * 0.5 : u1;

  return {
    north: { uv: [u1, v1, u1 + frontW, v1 + frontH], texture: '#0' },
    south: { uv: [u1, v1, u1 + frontW, v1 + frontH], texture: '#0' },
    east: { uv: [sideOffsetU, v1, sideOffsetU + sideW, v1 + frontH], texture: '#0' },
    west: { uv: [sideOffsetU, v1, sideOffsetU + sideW, v1 + frontH], texture: '#0' },
    up: { uv: [u1, v1, u1 + frontW, v1 + capH], texture: '#0' },
    down: { uv: [u1, v1, u1 + frontW, v1 + capH], texture: '#0' },
  };
}

function normalizeElements(rawElements: RawElement[], maxCount: number) {
  return rawElements.slice(0, maxCount).map((el, idx) => {
    const f0 = clampCoord(el.from?.[0] ?? 4);
    const f1 = clampCoord(el.from?.[1] ?? 0);
    const f2 = clampCoord(el.from?.[2] ?? 4);
    const t0 = clampCoord(el.to?.[0] ?? f0 + 2);
    const t1 = clampCoord(el.to?.[1] ?? f1 + 2);
    const t2 = clampCoord(el.to?.[2] ?? f2 + 2);

    const from: [number, number, number] = [Math.min(f0, t0), Math.min(f1, t1), Math.min(f2, t2)];
    const to: [number, number, number] = [
      Math.max(f0, t0) === from[0] ? Math.min(32, from[0] + 0.25) : Math.max(f0, t0),
      Math.max(f1, t1) === from[1] ? Math.min(32, from[1] + 0.25) : Math.max(f1, t1),
      Math.max(f2, t2) === from[2] ? Math.min(32, from[2] + 0.25) : Math.max(f2, t2),
    ];

    const u1 = clampUv(el.uvRect?.[0] ?? 0);
    const v1 = clampUv(el.uvRect?.[1] ?? 0);
    const u2 = clampUv(el.uvRect?.[2] ?? Math.min(16, u1 + 4));
    const v2 = clampUv(el.uvRect?.[3] ?? Math.min(16, v1 + 4));
    const uv: [number, number, number, number] = [
      Math.min(u1, u2),
      Math.min(v1, v2),
      Math.max(u1, u2) === Math.min(u1, u2) ? Math.min(16, Math.min(u1, u2) + 2) : Math.max(u1, u2),
      Math.max(v1, v2) === Math.min(v1, v2) ? Math.min(16, Math.min(v1, v2) + 2) : Math.max(v1, v2),
    ];

    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const dz = to[2] - from[2];
    const isThinPlane = Boolean(el.isCutoutPlane) || Math.min(dx, dy, dz) <= 0.4;

    const faces = isThinPlane
      ? {
          north: { uv, texture: '#0' },
          south: { uv, texture: '#0' },
          east: { uv, texture: '#0' },
          west: { uv, texture: '#0' },
          up: { uv, texture: '#0' },
          down: { uv, texture: '#0' },
        }
      : buildProportionalBoxFacesServer(from, to, uv);

    const angle = snapMinecraftAngle(Number(el.rotationAngle ?? 0));
    const axisRaw = String(el.rotationAxis || 'y').toLowerCase();
    const axis: 'x' | 'y' | 'z' = axisRaw === 'x' || axisRaw === 'z' ? axisRaw : 'y';
    const origin: [number, number, number] = [
      clampCoord(el.rotationOrigin?.[0] ?? (from[0] + to[0]) / 2),
      clampCoord(el.rotationOrigin?.[1] ?? (from[1] + to[1]) / 2),
      clampCoord(el.rotationOrigin?.[2] ?? (from[2] + to[2]) / 2),
    ];

    const bone = el.bone && VALID_BONES.has(el.bone) ? el.bone : undefined;

    return {
      id: `ai_el_${idx}_${Date.now()}`,
      name: String(el.name || `part_${idx}`).slice(0, 32),
      ...(bone ? { bone } : {}),
      ...(el.animateFloat ? { animateFloat: true } : {}),
      from,
      to,
      ...(angle !== 0 ? { rotation: { origin, axis, angle } } : {}),
      ...(el.emissive ? { emissive: true } : {}),
      faces,
    };
  });
}

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16mb' }));
  app.use(cookieParser());

  app.get('/api/auth/url', (req, res) => {
    const clientId = process.env['GITHUB_CLIENT_ID'];
    const clientSecret = process.env['GITHUB_CLIENT_SECRET'];
    if (!clientId || !clientSecret) {
      res.status(400).json({
        code: 'OAUTH_NOT_CONFIGURED',
        error: '尚未配置 GITHUB_CLIENT_ID 或 GITHUB_CLIENT_SECRET，请在 AI Studio 的 Settings > Secrets 中添加后再连接。',
      });
      return;
    }

    const visibility = typeof req.query['visibility'] === 'string' ? req.query['visibility'] : 'public';
    const scope = visibility === 'private' ? 'repo read:user' : 'public_repo read:user';

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      scope,
      state,
    });

    res.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorDesc =
      typeof req.query['error_description'] === 'string' ? req.query['error_description'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    if (error || !code) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, errorDesc || error || 'GitHub 授权已取消或缺少授权码'));
      return;
    }

    const stateCheck = consumeOAuthState(state, stateNonce);
    if (!stateCheck.ok) {
      const reasonMessages = {
        missing_state: '回调缺少 state 参数，请重新发起授权。',
        missing_cookie:
          '浏览器未发送授权校验 Cookie（常见于无痕模式、第三方 Cookie 被拦截，或未在预览域名下打开）。请允许第三方 Cookie，或点击面板中的「在独立标签页打开应用」后再授权。',
        expired_or_reused: '授权请求已过期或已被使用，请重新点击连接 GitHub 账号。',
        mismatch: '授权校验码不匹配，请关闭窗口后重试。',
      } as const;
      console.warn(
        `[OAuth Callback] state verification failed: reason=${stateCheck.reason} hasCookie=${Boolean(stateNonce)} host=${req.headers.host || ''}`,
      );
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, reasonMessages[stateCheck.reason]));
      return;
    }

    try {
      const tokenResp = await fetch(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: process.env['GITHUB_CLIENT_ID'] || '',
          client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        scope?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'GitHub 令牌换取失败');
      }

      let userSummary;
      try {
        userSummary = await fetchGitHubUser(tokenData.access_token);
      } catch {
        userSummary = undefined;
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSessionEntry(sessionId, tokenData.access_token, tokenData.scope || '', userSummary);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('GitHub OAuth callback error:', err);
      const message = err instanceof Error ? err.message : 'GitHub 令牌换取失败';
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, message));
    }
  });

  app.get('/api/auth/status', async (req, res) => {
    const configured = Boolean(
      process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET'],
    );
    const appUrl = getAppUrl();
    const callbackUrl = getRedirectUri('/auth/callback');
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getSessionEntry(sid);

    if (!session) {
      res.json({
        configured,
        connected: false,
        appUrl,
        callbackUrl,
        user: null,
        hasPrivateScope: false,
      });
      return;
    }

    let user = session.user;
    if (!user) {
      try {
        user = await fetchGitHubUser(session.accessToken);
        updateSessionUser(sid, user);
      } catch (err) {
        if (err instanceof GitHubPublishError && err.statusCode === 401) {
          deleteSessionToken(sid);
          res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
          res.json({
            configured,
            connected: false,
            appUrl,
            callbackUrl,
            user: null,
            hasPrivateScope: false,
          });
          return;
        }
      }
    }

    const scopes = session.scope
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    res.json({
      configured,
      connected: true,
      appUrl,
      callbackUrl,
      user: user ?? null,
      hasPrivateScope: scopes.includes('repo'),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSessionToken(sid);
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });

  app.post('/api/github/publish', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }

    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getSessionEntry(sid);
    if (!session) {
      res.status(401).json({
        code: 'UNAUTHORIZED',
        error: 'GitHub 授权已过期或未登录，请先连接 GitHub 账号。',
      });
      return;
    }

    try {
      const body = req.body as {
        repoName?: string;
        description?: string;
        isPrivate?: boolean;
        allowExistingRepo?: boolean;
        commitMessage?: string;
        snapshotFiles?: SnapshotFileInput[];
      };

      const result = await publishWorkspaceToGitHub({
        accessToken: session.accessToken,
        rootDir: __dirname,
        repoName: body.repoName,
        description: body.description,
        isPrivate: Boolean(body.isPrivate),
        allowExistingRepo: Boolean(body.allowExistingRepo),
        commitMessage: body.commitMessage,
        snapshotFiles: body.snapshotFiles,
      });

      res.json(result);
    } catch (err) {
      if (err instanceof GitHubPublishError) {
        const status = err.statusCode >= 502 && err.statusCode <= 504 ? 500 : err.statusCode;
        res.status(status).json({
          code: err.code,
          error: err.message,
          ...(err.repoUrl ? { repoUrl: err.repoUrl } : {}),
        });
        return;
      }
      console.error('GitHub publish error:', err);
      res.status(500).json({
        code: 'PUBLISH_FAILED',
        error: err instanceof Error ? err.message : '推送到 GitHub 失败，请稍后重试。',
      });
    }
  });

  app.post('/api/generate-model', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: '未检测到 GEMINI_API_KEY，请在 AI Studio 的 Settings > Secrets 中配置后再试。',
        });
        return;
      }

      const {
        prompt,
        category = 'suit',
        subType = 'crop',
        textureSize = 64,
        stageCount = 4,
        detailLevel = 'high',
      } = req.body as {
        prompt?: string;
        category?: 'crop' | 'tool' | 'weapon' | 'cosmetic' | 'suit';
        subType?: string;
        textureSize?: 16 | 32 | 64;
        stageCount?: number;
        detailLevel?: 'standard' | 'high';
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: '请输入模型创意描述。' });
        return;
      }

      const targetStages = category === 'crop' ? Math.max(2, Math.min(4, Number(stageCount) || 4)) : 1;
      const isHighDetail = detailLevel === 'high';
      const elementTarget = category === 'suit' ? '22 to 32' : isHighDetail ? '16 to 26' : '10 to 15';
      const maxElements = category === 'suit' ? 36 : isHighDetail ? 30 : 18;

      const systemPrompt = `You are a master Minecraft Java Edition 3D Blockbench / GeckoLib Armor & RPG Weapon artist.
Generate a studio-grade Minecraft 3D model using Blockbench best practices.

ARCHITECTURAL DETAILING RULES:
1. Minecraft coordinate space is [0..16] for a 1-block unit (allowed range [-16..32]). Front faces -Z (north), Back faces +Z (south).
2. Each cuboid must have 3 values in "from" and 3 values in "to" with from[i] < to[i].
3. Rotations are ONLY allowed on a single axis ('x', 'y', or 'z') with angle strictly one of [-45, -22.5, 0, 22.5, 45].
4. THREE-TIER DETAIL DECOMPOSITION (${elementTarget} elements per finished stage/model):
   - Tier 1 (Primary Silhouette): Core torso/hat/crown/shaft/soil.
   - Tier 2 (Secondary Craft): Layered collars, stepped shoulder pauldrons, cape/back-rings, beveled blade edges, ribbed grips, trellis stakes, thin cutout planes (mark "isCutoutPlane": true).
   - Tier 3 (Micro-Accents & Trim): Rivets, metal clasps, chest gems, glowing horns/crystals ("emissive": true), floating ear talismans or back halo ("animateFloat": true).
5. CATEGORY PROPORTIONS:
   - 'suit' (FULL PLAYER ARMOR + WEAPON KIT): Every element MUST specify "bone" as one of: 'head', 'torso', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'!
     Exact Bone-Local Skin Bounds (so armor fits snugly OVER player skin without covering face):
     * 'head': Skin head is X=4..12, Y=0..8, Z=4..12 (-Z is face!). Put hats/crowns/helms at Y=5.4..15, open face front Z=3..4 so eyes & hair show, optional horns/wings/floating ear ornaments ("animateFloat": true)!
     * 'torso': Skin torso is X=4..12, Y=0..12, Z=6..10 (-Z is chest front, +Z is back!). Build layered chestplate X=3.3..12.7 Y=2.2..11.9 Z=5.2..10.8, glowing chest gem Z=4.5..5.5, belt Y=0.1..2.4, waist coat tails Y=-5..1, AND epic back cape / wings / floating astrolabe ring at Z=10.8..14.4!
     * 'rightArm' (at player right X<8 outer) & 'leftArm' (at player left X>8 outer): Skin arm is X=6..10, Y=-2..10, Z=6..10. Add angled heavy shoulder pauldrons at Y=6.2..11.2, shoulder spikes, and forearm gauntlets at Y=-0.4..3.6!
     * 'rightLeg' & 'leftLeg': Skin leg is X=6..10, Y=0..12, Z=6..10. Add armored greaves at Y=4.2..11.8, knee crystal plates at Z=4.9..5.8, and trimmed boots at Y=-0.1..4.2!
     * Also provide "suitTheme" (primary, secondary, trim, accent, glow, hairColor hex strings) AND "weaponKitSpecs" (8 matching items: sword, pickaxe, axe, shovel/staff, scythe, hammer, ingot, crystal with Chinese names)!
   - 'crop': ${targetStages} progressive growth stages (stage 0 sprout -> final canopy + fruits with calyx + blossoms) grounded Y=0..16 X=2..14 Z=2..14.
   - 'tool': CustomCrops farm tool/machine (sprinkler / watering can / pot).
   - 'weapon': Epic RPG 3D weapon (pommel + wrapped grip + shaft X=7.4..8.6 Z=7.4..8.6 Y=-8..17 + layered crossguard + glowing core + curved blade).
   - 'cosmetic': Standalone hat/crown/wings around head X=3..13 Z=3..13 Y=6..14 or back Z=12.5..15.
6. TEXTURE ATLAS: Partition [0..16, 0..16] into 5 to 6 non-overlapping UV regions in "paletteRegions" using rich contrasting hex colors and patterns ('metal', 'woven', 'crystal', 'blade', 'leaf', 'wood', 'feather', 'stripe').
7. Return snake_case English "modelKey" and concise Chinese "displayName".`;

      const userPrompt = `Category: ${category} (${subType})
Detail Level: ${detailLevel} (${elementTarget} elements)
Target Texture Size: ${textureSize}x${textureSize}
Stage Count: ${targetStages}
User Prompt: ${prompt.trim()}`;

      const requestConfig = {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            modelKey: { type: Type.STRING },
            displayName: { type: Type.STRING },
            suitTheme: {
              type: Type.OBJECT,
              properties: {
                primary: { type: Type.STRING },
                secondary: { type: Type.STRING },
                trim: { type: Type.STRING },
                accent: { type: Type.STRING },
                glow: { type: Type.STRING },
                hairColor: { type: Type.STRING },
              },
            },
            weaponKitSpecs: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kind: {
                    type: Type.STRING,
                    description: 'One of: sword, rifle, bow, crossbow, trident, pickaxe, axe, shovel, hoe, scythe, hammer, spear, staff, shield, elytra, totem, ingot, crystal, gem',
                  },
                  name: { type: Type.STRING },
                  defaultScale: { type: Type.NUMBER },
                },
                required: ['kind', 'name'],
              },
            },
            paletteRegions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  uvRect: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  baseColor: { type: Type.STRING },
                  accentColor: { type: Type.STRING },
                  pattern: { type: Type.STRING },
                  silhouette: { type: Type.STRING },
                  outline: { type: Type.BOOLEAN },
                  sparkle: { type: Type.BOOLEAN },
                },
                required: ['uvRect', 'baseColor', 'accentColor', 'pattern'],
              },
            },
            stages: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  elements: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        bone: { type: Type.STRING },
                        animateFloat: { type: Type.BOOLEAN },
                        from: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                        to: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                        rotationAxis: { type: Type.STRING },
                        rotationAngle: { type: Type.NUMBER },
                        rotationOrigin: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                        uvRect: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                        isCutoutPlane: { type: Type.BOOLEAN },
                        emissive: { type: Type.BOOLEAN },
                      },
                      required: ['name', 'from', 'to', 'uvRect'],
                    },
                  },
                },
                required: ['label', 'elements'],
              },
            },
          },
          required: ['modelKey', 'displayName', 'paletteRegions', 'stages'],
        },
      };

      const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number }> = [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 0 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 300 },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 900 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 1600 },
      ];

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastErr: unknown = null;

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await new Promise((r) => setTimeout(r, attempt.delayMs));
        }
        try {
          response = await ai.models.generateContent({
            model: attempt.model,
            contents: userPrompt,
            config: {
              ...requestConfig,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            },
          });
          if (response?.text) break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient =
            msg.includes('503') ||
            msg.includes('UNAVAILABLE') ||
            msg.includes('429') ||
            msg.includes('RESOURCE_EXHAUSTED');
          if (!isTransient) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastErr || new Error('模型服务暂时繁忙，请稍后再试');
      }

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: 'AI 模型未返回有效内容，请重试。' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        modelKey: string;
        displayName: string;
        suitTheme?: {
          primary?: string;
          secondary?: string;
          trim?: string;
          accent?: string;
          glow?: string;
          hairColor?: string;
        };
        weaponKitSpecs?: Array<{
          kind: string;
          name: string;
          defaultScale?: number;
        }>;
        paletteRegions: Array<{
          uvRect: number[];
          baseColor: string;
          accentColor?: string;
          pattern?: string;
          silhouette?: string;
          outline?: boolean;
          sparkle?: boolean;
        }>;
        stages: Array<{
          label: string;
          elements: RawElement[];
        }>;
      };

      const safeKey =
        String(parsed.modelKey || 'custom_model')
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '_')
          .replace(/^_+|_+$/g, '') || 'custom_model';

      const sanitizedPalette = (parsed.paletteRegions || []).map((r) => ({
        uvRect: [
          clampUv(r.uvRect?.[0] ?? 0),
          clampUv(r.uvRect?.[1] ?? 0),
          clampUv(r.uvRect?.[2] ?? 8),
          clampUv(r.uvRect?.[3] ?? 8),
        ] as [number, number, number, number],
        baseColor: /^#[0-9a-fA-F]{6}$/.test(r.baseColor || '') ? r.baseColor : '#10b981',
        accentColor: /^#[0-9a-fA-F]{6}$/.test(r.accentColor || '') ? r.accentColor : '#6ee7b7',
        pattern: r.pattern || 'noise',
        silhouette: r.silhouette || 'full',
        outline: r.outline !== false,
        sparkle: Boolean(r.sparkle),
      }));

      const sanitizedStages = (parsed.stages || []).slice(0, 4).map((st, idx) => ({
        label: st.label || (targetStages > 1 ? `Stage ${idx}` : '高精成品'),
        elements: normalizeElements(st.elements || [], maxElements),
      }));

      if (sanitizedStages.length === 0) {
        res.status(502).json({ error: '生成的模型阶段为空，请换个描述再试。' });
        return;
      }

      const safeHex = (v: string | undefined, fb: string) =>
        /^#[0-9a-fA-F]{6}$/.test(v || '') ? v! : fb;

      const p0 = sanitizedPalette[0]?.baseColor || '#6366f1';
      const p1 = sanitizedPalette[1]?.baseColor || '#1e1b4b';
      const p2 = sanitizedPalette[1]?.accentColor || '#facc15';

      const suitTheme =
        category === 'suit'
          ? {
              primary: safeHex(parsed.suitTheme?.primary, p0),
              secondary: safeHex(parsed.suitTheme?.secondary, p1),
              trim: safeHex(parsed.suitTheme?.trim, p2),
              accent: safeHex(parsed.suitTheme?.accent, '#e0e7ff'),
              glow: safeHex(parsed.suitTheme?.glow, '#38bdf8'),
              hairColor: safeHex(parsed.suitTheme?.hairColor, '#fde047'),
            }
          : undefined;

      res.json({
        modelKey: safeKey,
        displayName: parsed.displayName || prompt.trim().slice(0, 24),
        suitTheme,
        weaponKitSpecs: category === 'suit' ? parsed.weaponKitSpecs || [] : undefined,
        paletteRegions: sanitizedPalette,
        stages: sanitizedStages,
      });
    } catch (err) {
      console.error('Model generation error:', err);
      const message = err instanceof Error ? err.message : '生成请求失败';
      res.status(500).json({
        error: `AI 生成失败: ${message}`,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));

  if (isProd) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BlockCraft Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
