import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type, type FunctionDeclaration } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

const ANDROID_ROOT = path.resolve(__dirname, 'android');

/**
 * Proposal-only tool declarations (§6 Owner-Only Administration).
 * AI agents can inspect authorized DPC state and SUBMIT PROPOSALS for OWNER
 * approval via IHecateDpcBridge — never directly execute privileged DPC writes.
 */
const AGENT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'propose_dpc_policy',
    description:
      'Submit a proposal to enable or disable an Android Enterprise or Samsung Knox policy for OWNER authorization.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        policyKey: {
          type: Type.STRING,
          description:
            'Policy key, e.g. disable_camera, disable_screen_capture, disallow_debugging_features, disallow_usb_file_transfer, disallow_unknown_sources, permission_policy_deny, disallow_config_private_dns, system_update_windowed, security_logging_monitor, network_logging_monitor, password_complexity_high, knox_firewall_rules',
        },
        enabled: {
          type: Type.BOOLEAN,
          description: 'Proposed desired state (true = enforce, false = disable).',
        },
        rationale: {
          type: Type.STRING,
          description: 'Concise explanation shown to the OWNER before approval.',
        },
      },
      required: ['policyKey', 'enabled', 'rationale'],
    },
  },
  {
    name: 'propose_vpn_dns_change',
    description:
      'Submit a proposal to update the independent Always-On VPN, lockdown mode, or Private DNS DoT resolver for OWNER authorization.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetKey: {
          type: Type.STRING,
          description: 'One of: alwaysOnEnabled, lockdownMode, privateDnsHost',
        },
        value: {
          type: Type.STRING,
          description: 'Proposed value ("true", "false", "dns.quad9.net", "one.one.one.one", "dns.adguard-dns.com", or "off").',
        },
        rationale: {
          type: Type.STRING,
          description: 'Concise reason shown to OWNER.',
        },
      },
      required: ['targetKey', 'value', 'rationale'],
    },
  },
  {
    name: 'propose_app_restriction',
    description:
      'Submit a proposal to suspend, unsuspend, or block/allow uninstall on an installed Android package for OWNER approval.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packageName: {
          type: Type.STRING,
          description: 'Android package name, e.g. com.discord or com.termux',
        },
        operation: {
          type: Type.STRING,
          description: 'One of: suspend, unsuspend, block_uninstall, allow_uninstall',
        },
        rationale: {
          type: Type.STRING,
          description: 'Concise reason shown to OWNER.',
        },
      },
      required: ['packageName', 'operation', 'rationale'],
    },
  },
  {
    name: 'launch_installed_app',
    description:
      'Non-privileged launcher action to open a discoverable installed app on the phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        packageName: {
          type: Type.STRING,
          description: 'Android package name to bring to foreground.',
        },
      },
      required: ['packageName'],
    },
  },
];

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Dedicated v1beta client for Gemini 3.8 TTS (SDK 3.x defaults to v1 which rejects speechMetadata/speechConfig)
const ttsApiKey = process.env.GEMINI_API_KEY?.trim();
const ttsAi =
  ttsApiKey && ttsApiKey !== 'MY_GEMINI_API_KEY'
    ? new GoogleGenAI({
        apiKey: ttsApiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

function collectAndroidFiles(
  dir: string,
  baseDir: string
): { path: string; module: string; content: string; language: string }[] {
  if (!fs.existsSync(dir)) return [];
  const results: { path: string; module: string; content: string; language: string }[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectAndroidFiles(full, baseDir));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      const top = rel.includes('/') ? rel.split('/')[0] : 'root';
      const ext = path.extname(entry.name).toLowerCase();
      const language =
        ext === '.kt' || ext === '.kts'
          ? 'kotlin'
          : ext === '.xml'
            ? 'xml'
            : ext === '.aidl'
              ? 'aidl'
              : ext === '.md'
                ? 'markdown'
                : 'text';
      results.push({
        path: `android/${rel}`,
        module: top,
        content: fs.readFileSync(full, 'utf8'),
        language,
      });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // SECURITY: No trusted device-local, two-factor session verifier exists yet.
  // Refuse ALL API requests rather than expose AI/TTS, device snapshots or
  // source listings to unauthenticated network clients. Remove this guard
  // only after implementing and testing native session attestation and
  // least-privilege authorization on each endpoint.
  app.use('/api', (_req, res) => {
    res.status(503).json({
      error: 'Aldar secure local authentication and API authorization are not implemented. API access is disabled.'
    });
  });

  app.get('/api/android-files', (_req, res) => {
    try {
      const files = collectAndroidFiles(ANDROID_ROOT, ANDROID_ROOT);
      res.json({ files });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to read Android project files.',
      });
    }
  });

  app.post('/api/agent', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const provider = typeof req.body?.provider === 'string' ? req.body.provider : 'gemini';
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const deviceSnapshot = req.body?.deviceSnapshot ?? {};

    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    if (provider !== 'gemini') {
      res.status(501).json({
        error: `Provider "${provider}" is configured as a pluggable adapter slot in :launcher (HecateAiOrchestrator.kt). Switch to Gemini for live execution in this preview.`,
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add a Gemini API key in Settings > Secrets to use the live Hecate AI agent.',
      });
      return;
    }

    const persona = req.body?.persona as
      | {
          name?: string;
          systemPrompt?: string;
          moodDirective?: string;
          contextSummary?: string;
        }
      | undefined;

    const basePersona =
      typeof persona?.systemPrompt === 'string' && persona.systemPrompt.trim().length > 0
        ? persona.systemPrompt.trim().slice(0, 1800)
        : 'You are Alder, an ancient woodland druid and guardian embodied as a grounded, articulate British man in his mid-thirties. Speak in a warm, measured southern British cadence with crisp diction, dry understatement, and natural British phrasing, avoiding sycophancy or archaic speech.';

    const systemInstruction = [
      basePersona,
      persona?.moodDirective ? String(persona.moodDirective).slice(0, 400) : '',
      persona?.contextSummary ? `Current context: ${String(persona.contextSummary).slice(0, 240)}` : '',
      'Device host: Samsung Galaxy S25 Ultra (SM-S938U) running Original Samsung Android / One UI with Hecate independent Local Device Policy Controller (com.hecate.dpc).',
      'STRICT SECURITY INVARIANT: The OWNER holds exclusive administrative authority. You can inspect sanitized DPC status and SUBMIT POLICY PROPOSALS via propose_dpc_policy, propose_vpn_dns_change, or propose_app_restriction, which always wait in the OWNER approval queue. Never claim you directly enforced a privileged policy without OWNER approval.',
      'For non-privileged app launching of discoverable apps, you may call launch_installed_app.',
      'Whenever the user asks to enable/disable a security restriction, modify VPN/DNS, or suspend/lock an app, ALWAYS call the corresponding propose_* tool(s) immediately.',
      'Give the direct answer first. Keep replies crisp, structured, unhurried, and 1–3 sentences long. Never sycophantic, never archaic, no emojis.',
      `Sanitized device snapshot: ${JSON.stringify(deviceSnapshot).slice(0, 6000)}`,
    ]
      .filter(Boolean)
      .join('\n');

    const contents = [
      ...history.slice(-8).map((m: { role?: string; text?: string }) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(m.text ?? '') }],
      })),
      { role: 'user', parts: [{ text: prompt }] },
    ];

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: AGENT_TOOLS }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const functionCalls = (response.functionCalls ?? []).map((fc) => ({
        name: fc.name ?? '',
        args: (fc.args ?? {}) as Record<string, unknown>,
      }));

      let replyText = response.text?.trim() ?? '';

      if (!replyText && functionCalls.length > 0) {
        const previousContent = response.candidates?.[0]?.content;
        if (previousContent) {
          const followup = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: [
              ...contents,
              previousContent,
              {
                role: 'user',
                parts: functionCalls.map((fc, idx) => ({
                  functionResponse: {
                    id: response.functionCalls?.[idx]?.id,
                    name: fc.name,
                    response: {
                      status:
                        fc.name === 'launch_installed_app'
                          ? 'not_executed'
                          : 'proposal_only_not_submitted',
                      args: fc.args,
                    },
                  },
                })),
              },
            ],
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          replyText = followup.text?.trim() ?? '';
        }
      }

      res.json({
        reply:
          replyText ||
          `Generated ${functionCalls.length} proposal(s); no device action was executed.`,
        actions: [], // No verified Android or Windows execution results.
        proposals: functionCalls,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Upstream Gemini API request failed.';
      const status =
        message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 502;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech generation.' });
      return;
    }

    if (!ttsAi) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured for server-side TTS.',
      });
      return;
    }

    const ALLOWED_VOICES = new Set(['Fenrir', 'Charon', 'Puck', 'Kore', 'Zephyr']);
    const requestedVoice = typeof req.body?.voiceName === 'string' ? req.body.voiceName : 'Fenrir';
    const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Fenrir';
    const voiceStyle =
      typeof req.body?.style === 'string' && req.body.style.trim().length > 0
        ? req.body.style.trim().slice(0, 400)
        : 'Deep, low-pitched southern British English male bass-baritone in his mid-thirties, rich chest resonance, subtle rugged warmth, natural Received Pronunciation without stiffness, unhurried measured pacing, calm masculine authority.';

    // Strip inline markdown backticks so speech sounds natural
    const cleanText = rawText.replace(/`/g, '').slice(0, 600);

    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: voiceStyle,
                },
              } as Record<string, unknown>,
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'TTS response contained no audio data.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voice: `${voiceName} (en-GB)`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Upstream Gemini TTS request failed.';
      res.status(502).json({ error: message });
    }
  });

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '127.0.0.1', () => {
    console.log(`Hecate server running at http://localhost:${PORT}`);
  });
}

startServer();
