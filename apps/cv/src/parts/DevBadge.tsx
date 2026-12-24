/** which checkout this dev server runs from. a production build holds none of its code */
export const DevBadge = async () => {
  if (process.env.NODE_ENV === 'production') return null;
  const { BuildBadge } = await import('@ui/kit/components/build-badge');

  return <BuildBadge />;
};
