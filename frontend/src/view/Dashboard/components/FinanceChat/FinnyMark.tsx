import finnyAvatar from '../../../../assets/finny.png';
import cn from '../../../../utils/cn';

interface FinnyMarkProps {
  className?: string;
}

export function FinnyMark({ className }: FinnyMarkProps) {
  return (
    <img
      src={finnyAvatar}
      alt=""
      width={683}
      height={540}
      className={cn('h-8 w-auto shrink-0', className)}
    />
  );
}
