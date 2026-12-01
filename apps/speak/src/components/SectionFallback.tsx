import type { FallbackProps } from 'react-error-boundary';

// stays inside the section's own box, names what failed, offers a retry
export const SectionFallback = (props: FallbackProps) => {
  const detail =
    props.error instanceof Error ? props.error.message : String(props.error);

  return (
    <section className='grid content-start gap-2 rounded-lg border border-border p-3'>
      <p className='m-0 font-semibold'>this column stopped drawing</p>
      <button
        className='justify-self-start rounded-md border border-border bg-muted px-3 py-1 text-sm hover:bg-card'
        onClick={props.resetErrorBoundary}
        type='button'>
        retry
      </button>
      {/* biome-ignore lint/suspicious/noUndeclaredEnvVars: vite's own build flag, never read from the shell */}
      {import.meta.env.DEV && (
        <details className='text-sm text-muted-foreground'>
          <summary>detail</summary>
          <pre className='whitespace-pre-wrap'>{detail}</pre>
        </details>
      )}
    </section>
  );
};
