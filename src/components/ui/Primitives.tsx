import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  MinusCircle,
  Sparkles,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import type { BadgeTone } from '@/utils/validators';

export function StatusBadge({
  tone,
  label,
  icon,
  className,
}: {
  tone: BadgeTone;
  label: string;
  icon?: ReactNode;
  className?: string;
}) {
  const toneClasses: Record<BadgeTone, string> = {
    safe: 'bg-[var(--safe-bg)] text-[var(--safe)] border-[var(--safe)]/25',
    warning: 'bg-[var(--warning-bg)] text-[var(--warning)] border-[var(--warning)]/25',
    danger: 'bg-[var(--danger-bg)] text-[var(--danger)] border-[var(--danger)]/30',
    offline: 'bg-[var(--offline-bg)] text-[var(--offline)] border-[var(--offline)]/25',
    accent: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/25',
  };

  const defaultIcons: Record<BadgeTone, ReactNode> = {
    safe: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />,
    warning: <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />,
    danger: <AlertOctagon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />,
    offline: <MinusCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />,
    accent: <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />,
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        toneClasses[tone],
        className,
      )}
    >
      {icon ?? defaultIcons[tone]}
      <span>{label}</span>
    </span>
  );
}

export function RadixSwitch({
  checked,
  onCheckedChange,
  id,
  ariaLabel,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  id?: string;
  ariaLabel?: string;
}) {
  return (
    <SwitchPrimitive.Root
      id={id}
      aria-label={ariaLabel}
      checked={checked}
      onCheckedChange={onCheckedChange}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-[var(--border-subtle)] transition-colors',
        checked ? 'bg-[var(--accent)]' : 'bg-[var(--offline-bg)]',
      )}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          'pointer-events-none block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform duration-150',
          checked ? 'translate-x-5.5' : 'translate-x-0.5',
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export function InfoTooltip({
  content,
  children,
}: {
  content: string;
  children: ReactNode;
}) {
  return (
    <TooltipPrimitive.Provider delayDuration={180}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            sideOffset={6}
            className="z-50 max-w-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] shadow-lg"
          >
            {content}
            <TooltipPrimitive.Arrow className="fill-[var(--bg-card)]" />
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}

export function BentoSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-2xl bg-[var(--border-subtle)]',
        className,
      )}
    />
  );
}
