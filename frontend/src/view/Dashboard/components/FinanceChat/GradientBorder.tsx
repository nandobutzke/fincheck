import type { ReactNode } from 'react';
import cn from '../../../../utils/cn';

interface GradientBorderProps {
  className?: string;
  children: ReactNode;
}

export function GradientBorder({ className, children }: GradientBorderProps) {
  return (
    <div
      data-chat-field
      className={cn(
        'rounded-2xl bg-gradient-to-r from-teal-800 via-cyan-300 to-grape-500 p-px shadow-lg shadow-teal-900/10',
        className,
      )}
    >
      <div className="h-full rounded-[15px] bg-white">
        {children}
      </div>
    </div>
  );
}
