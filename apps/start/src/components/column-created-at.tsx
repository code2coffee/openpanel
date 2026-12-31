import { useDateFormat } from '@/hooks/use-date-format';

export function ColumnCreatedAt({ children }: { children: Date | string }) {
  const { formatDateTime, timeAgo } = useDateFormat();
  const date = typeof children === 'string' ? new Date(children) : children;

  return (
    <div className="relative">
      <div className="absolute inset-0 opacity-0 transition-opacity duration-100 group-hover/row:opacity-100">
        {formatDateTime(date)}
      </div>
      <div className="text-muted-foreground transition-opacity duration-100 group-hover/row:opacity-0">
        {timeAgo(date)}
      </div>
    </div>
  );
}

ColumnCreatedAt.size = 150;
