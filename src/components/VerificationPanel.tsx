/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import type { GoldenTestResult, MobiusParams } from '../types';
import { runGoldenTests } from '../math/verification';
import { formatTemplate } from '../locales';
import { useI18n } from '../locales/i18n';
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, ShieldCheck } from 'lucide-react';

interface VerificationPanelProps {
  params: MobiusParams;
  initialResults: GoldenTestResult[];
}

export const VerificationPanel: React.FC<VerificationPanelProps> = ({ params, initialResults }) => {
  const { t } = useI18n();
  const [tests, setTests] = useState<GoldenTestResult[]>(initialResults);
  const [isExecuting, setIsExecuting] = useState(false);

  useEffect(() => {
    setTests(initialResults);
  }, [initialResults]);

  const handleRunTests = () => {
    setIsExecuting(true);
    setTimeout(() => {
      setTests(runGoldenTests(params));
      setIsExecuting(false);
    }, 150);
  };

  const passedCount = tests.filter((test) => test.status === 'PASSED').length;
  const failedCount = tests.filter((test) => test.status === 'FAILED').length;
  const pendingCount = tests.filter((test) => test.status === 'PENDING').length;

  const activeTests = tests.filter((test) => test.testScope === 'ACTIVE_CONFIG' || test.testScope === 'HYBRID');
  const standTests = tests.filter((test) => test.testScope === 'STAND_INVARIANT');
  const activePassed = activeTests.filter((test) => test.status === 'PASSED').length;
  const standPassed = standTests.filter((test) => test.status === 'PASSED').length;

  const summaryText = formatTemplate(t.console.verification.summaryPattern, {
    passed: passedCount,
    failed: failedCount,
    pending: pendingCount,
    total: tests.length,
    activePassed,
    activeTotal: activeTests.length,
    standPassed,
    standTotal: standTests.length,
  });

  return (
    <div className="bg-[#121926] rounded-xl border border-slate-800 p-4 space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-950/60 border border-emerald-500/35 flex items-center justify-center text-emerald-400 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-white font-semibold text-sm">{t.console.verification.title}</h3>
            <p className="text-xs text-slate-400 font-mono tabular-nums">{summaryText}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRunTests}
          disabled={isExecuting}
          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isExecuting ? 'animate-spin' : ''}`} />
          <span>{isExecuting ? t.console.verification.runningBtn : t.console.verification.rerunBtn}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {tests.map((test) => {
          const localizedTest = t.goldenTests[test.id];
          return (
            <div
              key={test.id}
              data-testid={`golden-test-${test.id}`}
              className="bg-[#0a0e16] p-3.5 rounded-lg border border-slate-800 flex flex-col justify-between space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-mono font-bold text-sky-300 px-1.5 py-0.5 rounded bg-sky-950/60 border border-sky-500/30">
                      {test.id}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                        test.testScope === 'ACTIVE_CONFIG'
                          ? 'bg-cyan-950/60 text-cyan-200 border-cyan-500/30'
                          : test.testScope === 'HYBRID'
                          ? 'bg-indigo-950/60 text-indigo-200 border-indigo-500/30'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {t.console.scopeLabels[test.testScope]}
                    </span>
                    {test.legacyId && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-400">
                        {test.legacyId}
                      </span>
                    )}
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 font-mono">
                      {t.console.verification.categories[test.category]}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-950/50 text-indigo-300 font-mono border border-indigo-500/25">
                      {t.console.epistemicLabels[test.epistemicTag]}
                    </span>
                  </div>
                  <h4 className="text-xs font-semibold text-white mt-2">
                    {localizedTest?.name ?? test.name}
                  </h4>
                </div>

                {test.status === 'PASSED' && (
                  <div className="flex items-center gap-1 text-emerald-300 text-[11px] font-mono bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-500/30 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.console.verification.passed}</span>
                  </div>
                )}
                {test.status === 'FAILED' && (
                  <div className="flex items-center gap-1 text-rose-300 text-[11px] font-mono bg-rose-950/60 px-2 py-0.5 rounded border border-rose-500/35 shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{t.console.verification.failed}</span>
                  </div>
                )}
                {test.status === 'PENDING' && (
                  <div className="flex items-center gap-1 text-amber-200 text-[11px] font-mono bg-amber-950/60 px-2 py-0.5 rounded border border-amber-500/35 shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{t.console.verification.pending}</span>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-400 leading-snug">
                {localizedTest?.description ?? test.description}
              </p>
              {test.details && <p className="text-[11px] font-mono text-amber-200/90 break-words">{test.details}</p>}

              <div className="flex items-center justify-between text-[11px] font-mono pt-2 border-t border-slate-800 text-slate-400 tabular-nums">
                <div>
                  {t.console.verification.residual}:{' '}
                  <span className="text-slate-100">
                    {test.residual !== null ? test.residual.toExponential(2) : t.console.verification.na}
                  </span>
                </div>
                <div>
                  {t.console.verification.tolerance}:{' '}
                  <span className="text-slate-300">
                    {test.tolerance !== null ? test.tolerance.toExponential(2) : t.console.verification.na}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
