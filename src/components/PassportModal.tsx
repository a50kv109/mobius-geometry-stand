/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import type { GeometryPassport, GoldenTestResult, MobiusCanonicalState } from '../types';
import { buildGeometryPassport } from '../math/canonicalState';
import { useI18n } from '../locales/i18n';
import { AlertTriangle, Check, Copy, Download, FileText, ShieldCheck, X } from 'lucide-react';

interface PassportModalProps {
  canonicalState: MobiusCanonicalState;
  testResults: GoldenTestResult[];
  testsConfigurationId: string;
  isOpen: boolean;
  onClose: () => void;
}

export const PassportModal: React.FC<PassportModalProps> = ({
  canonicalState,
  testResults,
  testsConfigurationId,
  isOpen,
  onClose,
}) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [passport, setPassport] = useState<GeometryPassport | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setPassport(null);
    buildGeometryPassport(canonicalState, testResults, testsConfigurationId).then((res) => {
      if (!cancelled) setPassport(res);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, canonicalState, testResults, testsConfigurationId]);

  if (!isOpen) return null;

  const jsonString = passport ? JSON.stringify(passport, null, 2) : t.passportModal.computing;

  const handleCopy = () => {
    if (!passport) return;
    navigator.clipboard.writeText(jsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!passport) return;
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mobius-passport-${passport.cacheKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.passportModal.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070a10]/85"
    >
      <div className="bg-[#0d121b] border border-slate-700 rounded-xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <FileText className="w-4 h-4 text-sky-400" />
            <h3 className="text-white font-semibold text-sm">{t.passportModal.title}</h3>
            {passport && (
              <span
                data-testid="passport-verification-badge"
                className={`text-[11px] font-mono px-2 py-0.5 rounded border flex items-center gap-1 ${
                  passport.verificationSummary.status === 'VERIFIED'
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/35'
                    : passport.verificationSummary.status === 'FAILED'
                    ? 'bg-rose-950/60 text-rose-300 border-rose-500/40'
                    : 'bg-amber-950/60 text-amber-200 border-amber-500/35'
                }`}
              >
                {passport.verificationSummary.status === 'VERIFIED' ? (
                  <ShieldCheck className="w-3 h-3" />
                ) : (
                  <AlertTriangle className="w-3 h-3" />
                )}
                <span>
                  {t.passportModal.mathLabel}: {passport.verificationSummary.status}
                </span>
              </span>
            )}
            {passport && (
              <span
                data-testid="passport-digest-status-badge"
                className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                  passport.digestStatus === 'COMPUTED'
                    ? 'bg-sky-950/60 text-sky-300 border-sky-500/35'
                    : 'bg-rose-950/60 text-rose-300 border-rose-500/40'
                }`}
              >
                SHA-256: {passport.digestStatus}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.passportModal.closeAria}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto console-scroll space-y-3 flex-1">
          <p className="text-xs text-slate-400 leading-relaxed">{t.passportModal.disclaimer}</p>

          {passport && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] font-mono">
              <div className="bg-[#070a10] p-2.5 rounded-lg border border-slate-800">
                <div className="text-slate-400 font-sans">{t.passportModal.semanticIdLabel}</div>
                <div className="text-sky-300 truncate mt-0.5">{passport.semanticId}</div>
              </div>
              <div className="bg-[#070a10] p-2.5 rounded-lg border border-slate-800">
                <div className="text-slate-400 font-sans">
                  {t.passportModal.shaLabel} ({passport.digestStatus})
                </div>
                <div
                  data-testid="passport-sha256"
                  className={`truncate mt-0.5 ${
                    passport.digestStatus === 'COMPUTED' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {passport.contentDigest}
                </div>
              </div>
            </div>
          )}

          <div className="bg-[#070a10] rounded-lg p-3.5 border border-slate-800 font-mono text-xs text-slate-300 overflow-x-auto">
            <pre>{jsonString}</pre>
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800 bg-[#0a0e16]">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!passport}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium rounded-lg border border-slate-700 transition-colors flex items-center gap-1.5 disabled:opacity-40"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? t.passportModal.copiedBtn : t.passportModal.copyBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!passport}
            className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.passportModal.downloadBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
