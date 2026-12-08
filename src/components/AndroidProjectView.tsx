import { useEffect, useState } from 'react';
import { Check, Copy, FileCode2, Terminal } from 'lucide-react';

interface AndroidFile {
  path: string;
  module: string;
  content: string;
  language: string;
}

const MODULES = ['all', 'dpc', 'launcher', 'bridge-contract', 'docs', 'root'] as const;
type ModuleFilter = (typeof MODULES)[number];

const MODULE_LABELS: Record<ModuleFilter, string> = {
  all: 'All',
  dpc: ':dpc',
  launcher: ':launcher',
  'bridge-contract': ':bridge-contract',
  docs: 'docs',
  root: 'root',
};

export function AndroidProjectView() {
  const [files, setFiles] = useState<AndroidFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState<ModuleFilter>('all');
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/android-files')
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        return res.json() as Promise<{ files: AndroidFile[] }>;
      })
      .then((data) => {
        if (!active) return;
        setFiles(data.files);
        if (data.files.length > 0) {
          const preferred =
            data.files.find((f) => f.path.endsWith('PolicyEngine.kt')) ?? data.files[0];
          setSelectedPath(preferred.path);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load Android source files.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleFiles =
    moduleFilter === 'all' ? files : files.filter((f) => f.module === moduleFilter);

  const selectedFile =
    visibleFiles.find((f) => f.path === selectedPath) ?? visibleFiles[0] ?? null;

  const handleCopy = async () => {
    if (!selectedFile) return;
    await navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-white/[0.08] pb-6">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#94A3B8]">
          Multi-Module Kotlin & Jetpack Compose · Section 10
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#ECEFF4]">
          Native Android Project Explorer
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-[#94A3B8]">
          This workspace builds two independently updatable APKs signed with the same owner keystore so the signature-level IPC permission (<span className="font-mono text-xs text-[#CBD5E1]">com.hecate.dpc.permission.PROPOSE_POLICY</span>) binds <span className="font-mono text-xs text-[#CBD5E1]">:launcher</span> to <span className="font-mono text-xs text-[#CBD5E1]">:dpc</span>.
        </p>
      </div>

      {/* Build & provisioning command reference */}
      <div className="grid gap-3 rounded-xl border border-white/[0.08] bg-[#111419] p-4 lg:grid-cols-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium text-[#ECEFF4]">
            <Terminal className="h-3.5 w-3.5 text-[#D4A359]" />
            Build both independent APKs
          </p>
          <pre className="mt-1.5 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#090B0E] px-3 py-2 font-mono text-[11px] text-[#CBD5E1]">
            ./gradlew :dpc:assembleRelease :launcher:assembleRelease
          </pre>
        </div>
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium text-[#ECEFF4]">
            <Terminal className="h-3.5 w-3.5 text-[#34D399]" />
            Provision Device Owner (SM-S938U)
          </p>
          <pre className="mt-1.5 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#090B0E] px-3 py-2 font-mono text-[11px] text-[#CBD5E1]">
            adb shell dpm set-device-owner com.hecate.dpc/.admin.HecateDeviceAdminReceiver
          </pre>
        </div>
      </div>

      {/* Module filter tabs */}
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Android Gradle modules">
        {MODULES.map((mod) => {
          const count =
            mod === 'all' ? files.length : files.filter((f) => f.module === mod).length;
          return (
            <button
              key={mod}
              type="button"
              role="tab"
              aria-selected={moduleFilter === mod}
              onClick={() => setModuleFilter(mod)}
              className={`rounded-md px-3 py-1.5 font-mono text-xs transition-colors ${
                moduleFilter === mod
                  ? 'bg-white/[0.12] text-[#ECEFF4]'
                  : 'text-[#94A3B8] hover:text-[#ECEFF4]'
              }`}
            >
              {MODULE_LABELS[mod]} <span className="text-[#64748B]">({count})</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <p className="py-8 text-sm text-[#94A3B8]">Loading Android project files…</p>
      ) : error ? (
        <div role="alert" className="rounded-xl border border-[#F87171]/35 bg-[#F87171]/10 p-4 text-xs text-[#FECACA]">
          {error}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* File list */}
          <aside className="max-h-[540px] overflow-y-auto rounded-xl border border-white/[0.08] bg-[#111419] p-2 lg:col-span-4">
            <ul className="space-y-0.5">
              {visibleFiles.map((file) => {
                const active = selectedFile?.path === file.path;
                const shortName = file.path.split('/').pop() ?? file.path;
                return (
                  <li key={file.path}>
                    <button
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'bg-[#D4A359]/15 text-[#ECEFF4]'
                          : 'text-[#94A3B8] hover:bg-white/[0.04] hover:text-[#ECEFF4]'
                      }`}
                    >
                      <FileCode2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4A359]" />
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-medium">{shortName}</p>
                        <p className="truncate font-mono text-[10px] text-[#64748B]">
                          {file.path}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Code preview */}
          <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#090B0E] lg:col-span-8">
            {selectedFile ? (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#111419] px-4 py-2.5">
                  <span className="truncate font-mono text-xs text-[#CBD5E1]">
                    {selectedFile.path}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-white/[0.12] px-2.5 text-[11px] font-medium text-[#ECEFF4] hover:bg-white/[0.06]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-[#34D399]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-[490px] overflow-auto p-4 font-mono text-[11.5px] leading-relaxed text-[#CBD5E1]">
                  <code>{selectedFile.content}</code>
                </pre>
              </>
            ) : (
              <div className="p-8 text-center text-xs text-[#64748B]">
                No files in this module.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
