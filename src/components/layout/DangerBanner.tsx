import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, AlertOctagon, Check, Megaphone, Volume2, VolumeX } from 'lucide-react';
import { triggerDeviceBuzzerApi } from '@/api/endpoints';
import { useTelemetryStore } from '@/store/useTelemetryStore';

export function DangerBanner() {
  const queryClient = useQueryClient();
  const activeDangerAlarms = useTelemetryStore((s) => s.activeDangerAlarms);
  const acknowledgeDangerAlarm = useTelemetryStore((s) => s.acknowledgeDangerAlarm);
  const setRoute = useTelemetryStore((s) => s.setRoute);
  const audioMuted = useTelemetryStore((s) => s.audioMuted);
  const toggleAudioMute = useTelemetryStore((s) => s.toggleAudioMute);
  const settings = useTelemetryStore((s) => s.settings);
  const remoteBuzzer = useTelemetryStore((s) => s.remoteBuzzer);
  const setRemoteBuzzer = useTelemetryStore((s) => s.setRemoteBuzzer);

  const buzzerMutation = useMutation({
    mutationFn: (active: boolean) =>
      triggerDeviceBuzzerApi(
        active
          ? {
              active: true,
              mode: 'pulse',
              severity: 'critical',
              reason: primaryAlarm ? `${primaryAlarm.sensor}: ${primaryAlarm.readingLabel}` : 'Critical dashboard alarm',
              duration_sec: 30,
            }
          : { active: false, mode: 'off' },
        settings,
      ),
    onSuccess: (nextState) => {
      setRemoteBuzzer(nextState);
      queryClient.invalidateQueries({ queryKey: ['latest-telemetry'] });
    },
  });

  const activeUnacked = activeDangerAlarms.filter((a) => !a.acknowledged);
  const primaryAlarm = activeUnacked[0];

  return (
    <AnimatePresence>
      {primaryAlarm && (
        <motion.div
          key={primaryAlarm.id}
          initial={{ opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -24 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          role="alert"
          aria-live="assertive"
          className="sticky top-0 z-50 border-b border-red-400/40 bg-red-600 px-4 py-3 text-white shadow-lg sm:px-6"
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <AlertOctagon className="h-5 w-5 animate-pulse" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-white/20 px-2 py-0.5 font-mono text-xs font-bold tracking-wide uppercase">
                    {primaryAlarm.sensor} Danger Threshold
                  </span>
                  <span className="mono-tabular text-sm font-bold sm:text-base">
                    {primaryAlarm.readingLabel}
                  </span>
                  {activeUnacked.length > 1 && (
                    <span className="rounded-full bg-black/20 px-2 py-0.5 text-xs font-semibold">
                      +{activeUnacked.length - 1} more active
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-red-50">
                  {primaryAlarm.actionText}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={buzzerMutation.isPending}
                onClick={() => buzzerMutation.mutate(!remoteBuzzer?.active)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25 disabled:opacity-50"
              >
                <Megaphone className="h-4 w-4" />
                <span>{remoteBuzzer?.active ? 'Silence ESP32' : 'Ring ESP32 Buzzer'}</span>
              </button>

              <button
                type="button"
                onClick={toggleAudioMute}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                title={audioMuted ? 'Unmute alarm chime' : 'Mute alarm chime'}
              >
                {audioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span>{audioMuted ? 'Muted' : 'Chime On'}</span>
              </button>

              <button
                type="button"
                onClick={() => setRoute('alerts')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
              >
                <Activity className="h-4 w-4" />
                <span>View Live Sensor</span>
              </button>

              <button
                type="button"
                onClick={() => acknowledgeDangerAlarm(primaryAlarm.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-red-700 shadow-sm transition hover:bg-red-50"
              >
                <Check className="h-4 w-4" />
                <span>Acknowledge Alarm</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
