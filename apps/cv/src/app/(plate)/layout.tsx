import { Plate } from '@/parts/Plate';
import { TrySwitch } from '@/record/TrySwitch';

export default function PlateLayout(props: React.PropsWithChildren) {
  return (
    <>
      <Plate>{ props.children }</Plate>
      { process.env.VERCEL_ENV !== 'production' && <TrySwitch /> }
    </>
  );
}
