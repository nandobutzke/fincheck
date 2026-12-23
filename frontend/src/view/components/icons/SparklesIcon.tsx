interface SparklesIconProps {
  className?: string;
}

export function SparklesIcon({ className }: SparklesIconProps) {
  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M9.2 2.4c.2-.6 1-.6 1.2 0L11.6 6l3.6 1.2c.6.2.6 1 0 1.2L11.6 9.6 10.4 13.2c-.2.6-1 .6-1.2 0L8 9.6 4.4 8.4c-.6-.2-.6-1 0-1.2L8 6 9.2 2.4Z" />
      <path d="M17.1 12.2c.15-.45.75-.45.9 0l.7 2.1 2.1.7c.45.15.45.75 0 .9l-2.1.7-.7 2.1c-.15.45-.75.45-.9 0l-.7-2.1-2.1-.7c-.45-.15-.45-.75 0-.9l2.1-.7.7-2.1Z" />
      <path d="M16.4 3.6c.1-.3.5-.3.6 0l.35 1.05 1.05.35c.3.1.3.5 0 .6l-1.05.35-.35 1.05c-.1.3-.5.3-.6 0l-.35-1.05-1.05-.35c-.3-.1-.3-.5 0-.6l1.05-.35.35-1.05Z" />
    </svg>
  );
}
