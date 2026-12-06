import { InfoButton } from '@/components/ui/info-button';
import type { InfobarContent } from '@/components/ui/infobar';

interface HeadingProps {
  title: string;
  description: string;
  infoContent?: InfobarContent;
}

export function Heading({ title, description, infoContent }: HeadingProps) {
  return (
    <div>
      <div className='flex items-center gap-2'>
        <h2 className='font-display text-2xl font-bold uppercase tracking-[-0.04em] text-foreground '>
          {title}
        </h2>
        {infoContent && (
          <div className='pt-1'>
            <InfoButton content={infoContent} />
          </div>
        )}
      </div>
      {description ? (
        <p className='mt-1 text-sm font-medium text-muted-foreground sm:text-base'>
          {description}
        </p>
      ) : null}
    </div>
  );
}
